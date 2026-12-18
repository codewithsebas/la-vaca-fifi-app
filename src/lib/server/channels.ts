import "server-only";
import { createHash } from "node:crypto";
import { BLOCKING_STATUSES, isFromBooking } from "@/lib/booking";
import {
  addedNights,
  cancelledByBooking,
  expandParts,
  goneKind,
  isPart,
  linkFor,
  lostNights,
  type NightRange,
  ownedByBooking,
  reservationOf,
  subtractNights,
  trimmedFrom,
  uidOf,
} from "@/lib/channel-links";
import { config } from "@/lib/config";
import { addDays, fmtDate, nightsBetween, todayISO } from "@/lib/format";
import { buildIcs, parseIcs, type IcsEvent } from "@/lib/server/ical";
import type { Tables } from "@/lib/supabase/database.types";
import { createServiceClient } from "@/lib/supabase/server";
import type { ChannelCalendar, ChannelReview, ChannelSyncResult, ChannelSyncRun, NotificationKind } from "@/lib/types";
import { type Db, isMissingTable } from "@/lib/server/db";
import { env } from "@/lib/server/env";

// Booking.com por calendarios iCal (extranet → Tarifas y disponibilidad → Sincronizar calendarios), en ambos sentidos.
// En Booking hay una habitación por cabaña física (una unidad cada una), así que cada calendario es una cabaña del panel.
//   Booking → panel: se lee el enlace de exportación de cada cabaña y sus noches quedan en channel_stays, que ocupan esa
//   cabaña como un bloqueo. Si caen sobre una reserva del panel que Booking aún no conocía, se avisa de una posible sobreventa.
//   Panel → Booking: /api/ical/<token> publica las noches ocupadas de la cabaña (reservas activas y bloqueos); Booking lo
//   importa a su ritmo y las cierra allá. Ojo: Booking deja de publicar en su calendario las noches que el panel le cierra,
//   aunque sean reservas suyas. Por eso el panel no le publica las reservas que vienen de Booking (ownedByBooking). Así,
//   si Booking deja de publicar una reserva suya, se canceló: el panel la cancela solo y sin aviso (cancelledByBooking).
//   Ninguna estadía desaparece sin aviso: si Booking quita noches, las une o las publica donde el panel ya tenía algo, la
//   estadía queda «por revisar» con su explicación. Cada cambio queda en channel_sync_runs.
// Se lee cada 5 minutos (pg_cron → /api/channels/sync) y cuando el panel lo pide. sync_started_at hace de candado.

type CalendarRow = Tables<"channel_calendars">;
type StayRow = Tables<"channel_stays">;

// `base`: dirección pública del panel (siteUrl), para el enlace que Booking importa.
export function calendarOf(c: CalendarRow, base: string): ChannelCalendar {
  return {
    id: c.id,
    label: c.label,
    cabinTypeId: c.cabin_type_id,
    unit: c.unit,
    importUrl: c.import_url,
    exportUrl: `${base}/api/ical/${c.export_token}`,
    lastSyncedAt: c.last_synced_at,
    lastFetchedAt: c.last_fetched_at,
    lastStatus: (c.last_status as ChannelCalendar["lastStatus"]) ?? null,
    lastError: c.last_error,
    lastEventCount: c.last_event_count,
  };
}

const FETCH_TIMEOUT_MS = 8000;
const MAX_BYTES = 1_000_000;
const HISTORY_DAYS = 400; // fechas pasadas que se guardan (ocupación del último año)
const HORIZON_DAYS = 800; // fechas futuras que se aceptan
const MAX_NIGHTS = 366;
const LONG_CLOSURE = 30; // más noches que esto es un cierre del extranet, no una reserva

// Solo https. En desarrollo también http hacia este equipo (para probar con un archivo .ics local).
export function validImportUrl(url: string) {
  try {
    const u = new URL(url);
    if (u.protocol === "https:") return true;
    return !env.isProduction && u.protocol === "http:" && ["localhost", "127.0.0.1"].includes(u.hostname);
  } catch {
    return false;
  }
}

async function fetchIcs(url: string): Promise<IcsEvent[]> {
  let res: Response;
  try {
    res = await fetch(url, {
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { Accept: "text/calendar, text/plain;q=0.9, */*;q=0.1", "User-Agent": "La Vaca Fifi (sincronizacion de calendario)" },
    });
  } catch (e) {
    throw new Error((e as Error)?.name === "TimeoutError" ? "Booking no respondió a tiempo." : "No se pudo conectar con el enlace del calendario.");
  }
  if (!res.ok)
    throw new Error(
      res.status === 404 || res.status === 410
        ? "El enlace ya no existe (404): cópialo de nuevo desde el extranet de Booking."
        : `El enlace respondió con un error (${res.status}).`,
    );
  if (Number(res.headers.get("content-length") || 0) > MAX_BYTES) throw new Error("El calendario es demasiado grande.");
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error("El calendario es demasiado grande.");
  try {
    return parseIcs(text);
  } catch {
    throw new Error("El enlace no devuelve un calendario iCal. Usa el enlace de exportación del extranet de Booking.");
  }
}

// Fuera de producción (QA) los avisos se crean ya marcados como enviados: no salen como notificación push al celular.
async function notify(sb: Db, kind: NotificationKind, title: string, body: string, code: string | null) {
  const quiet = env.appEnv !== "pdn";
  await sb
    .from("admin_notifications")
    .insert({ kind, title: title.slice(0, 160), body: body.slice(0, 400), reservation_code: code, ...(quiet ? { pushed_at: new Date().toISOString() } : {}) })
    .throwOnError();
}

// Toma el calendario si nadie lo leyó (o intentó leer) en los últimos `minAgeMs`. Devuelve false si otro lo tiene.
async function claim(sb: Db, cal: CalendarRow, minAgeMs: number) {
  const cutoff = new Date(Date.now() - minAgeMs).toISOString();
  const { data } = await sb
    .from("channel_calendars")
    .update({ sync_started_at: new Date().toISOString() })
    .eq("id", cal.id)
    .or(`sync_started_at.is.null,sync_started_at.lt."${cutoff}"`)
    .select("id")
    .throwOnError();
  return data.length > 0;
}

// Booking a veces repite el UID en eventos con fechas distintas: la clave de cada fecha es el UID con sus noches.
const keyOf = (e: Pick<IcsEvent, "uid" | "checkIn" | "checkOut">) => `${e.uid}|${e.checkIn}|${e.checkOut}`.slice(0, 600);

// Lo ocupado en el panel en esa cabaña (reservas activas y bloqueos) entre first y last (exclusivo), con su última edición.
// booking: la reserva vino de Booking.
async function panelBusy(sb: Db, cal: CalendarRow, first: string, last: string) {
  const [{ data: rs }, { data: bs }] = await Promise.all([
    sb
      .from("reservations")
      .select("code, check_in, check_out, updated_at, source, channel")
      .eq("cabin_type_id", cal.cabin_type_id)
      .eq("unit", cal.unit)
      .in("status", BLOCKING_STATUSES)
      .lt("check_in", last)
      .gt("check_out", first)
      .throwOnError(),
    sb
      .from("blocks")
      .select("from_date, to_date, updated_at")
      .eq("cabin_type_id", cal.cabin_type_id)
      .eq("unit", cal.unit)
      .lt("from_date", last)
      .gte("to_date", first)
      .throwOnError(),
  ]);
  return [
    ...rs.map((r) => ({ code: r.code as string | null, from: r.check_in, to: r.check_out, at: r.updated_at, booking: isFromBooking(r) })),
    ...bs.map((b) => ({ code: null, from: b.from_date, to: addDays(b.to_date, 1), at: b.updated_at, booking: false })),
  ];
}

// Reservas activas del panel que vinieron de Booking en esa cabaña y que aún no están enlazadas a ninguna estadía.
async function unlinkedBookingReservations(sb: Db, cal: CalendarRow) {
  const { data: rs } = await sb
    .from("reservations")
    .select("code, check_in, check_out")
    .eq("cabin_type_id", cal.cabin_type_id)
    .eq("unit", cal.unit)
    .eq("source", "import")
    .eq("channel", "Booking.com")
    .in("status", BLOCKING_STATUSES)
    .gt("check_out", addDays(todayISO(), -1))
    .throwOnError();
  if (!rs.length) return [];
  const { data: linked } = await sb
    .from("channel_stays")
    .select("reservation_code")
    .in(
      "reservation_code",
      rs.map((r) => r.code),
    )
    .throwOnError();
  const taken = new Set(linked.map((s) => s.reservation_code));
  return rs.filter((r) => !taken.has(r.code)).map((r) => ({ code: r.code, checkIn: r.check_in, checkOut: r.check_out }));
}

type Busy = Awaited<ReturnType<typeof panelBusy>>[number];
const span = (r: NightRange) => `del ${fmtDate(r.from)} al ${fmtDate(r.to)}`;
const spans = (rs: NightRange[]) => rs.map(span).join(" y ");
const overlaps = (r: NightRange, b: NightRange) => b.from < r.to && r.from < b.to;
const who = (bs: Busy[]) => [...new Set(bs.map((b) => (b.code ? `la reserva ${b.code}` : "un bloqueo")))].join(" y ");

// Por qué hay que mirar una estadía sin reserva que Booking dejó de publicar, o null si no se perdió ninguna noche. Las
// noches que en el panel ya tienen una reserva de Booking tampoco se perdieron: esa reserva las representa.
function reviewGone(
  stay: { checkIn: string; checkOut: string },
  incoming: IcsEvent[],
  busy: Busy[],
  today: string,
): { kind: ChannelReview; note: string } | null {
  if (nightsBetween(stay.checkIn, stay.checkOut) > LONG_CLOSURE) return null;
  const lost = lostNights(stay, incoming, today).flatMap((r) =>
    subtractNights(
      r,
      busy.filter((b) => b.booking),
    ),
  );
  if (!lost.length) return null;
  const closing = busy.filter((b) => !b.booking && lost.some((r) => overlaps(r, b)));
  return closing.length
    ? {
        kind: "hidden",
        note: `Booking dejó de publicar las noches ${spans(lost)}, y el panel las cierra con ${who(closing)}. Booking esconde sus reservas cuando el panel cierra esas noches: puede seguir activa.`,
      }
    : { kind: "vanished", note: `Booking dejó de publicar las noches ${spans(lost)}. Casi siempre es una cancelación o un cambio de fechas.` };
}

// Guarda las fechas de Booking de la cabaña. Lo nuevo se marca como eco si todas sus noches ya estaban ocupadas en el
// panel antes de que Booking descargara el enlace del panel (Booking las cerró por eso); si no, ocupa la cabaña y, si cae
// sobre una reserva del panel, se avisa de una posible sobreventa. Una noche nueva con el UID de una enlazada (Booking
// recorta cada día las noches pasadas o cambió las fechas) hereda el enlace. Lo que ya no viene y aún no termina se quita;
// si estaba enlazada a una reserva, esa reserva se cancela sola (cancelGoneBookingReservations). Si no lo estaba,
// queda «por revisar» con su explicación (reviewGone), igual que las que crecen o llegan sobre algo del panel. Un eco deja
// de serlo en cuanto el panel libera alguna de sus noches, y una estadía con las mismas fechas que una reserva de Booking del
// panel se enlaza sola a ella.
async function applyStays(sb: Db, cal: CalendarRow, events: IcsEvent[], label: string, result: ChannelSyncResult) {
  const today = todayISO();
  const { data: existing } = await sb.from("channel_stays").select("*").eq("calendar_id", cal.id).throwOnError();
  const stored = existing.map((s) => ({
    externalUid: s.external_uid,
    checkIn: s.check_in,
    checkOut: s.check_out,
    reservationCode: s.reservation_code,
    removedAt: s.removed_at,
  }));
  // Una estadía que el equipo dividió sigue llegando unida: se compara por partes (channel-links.ts).
  const incoming = new Map(expandParts(events, stored, today).map((e) => [keyOf(e), e]));
  // Booking recorta cada día las noches que ya pasaron de una estadía en curso (y le cambia el UID): la estadía guardada
  // conserva su entrada original y su enlace, y solo toma la clave nueva. Así el calendario la sigue mostrando completa.
  const keys = new Set(existing.map((s) => s.external_uid));
  const adopt = (s: StayRow) => !s.removed_at && !incoming.has(s.external_uid);
  for (const [k, e] of incoming) {
    if (keys.has(k)) continue;
    const s = trimmedFrom(
      e,
      existing
        .filter(adopt)
        .map((x) => ({ ...x, externalUid: x.external_uid, checkIn: x.check_in, checkOut: x.check_out, reservationCode: x.reservation_code })),
      today,
    );
    if (!s) continue;
    await sb.from("channel_stays").update({ external_uid: k }).eq("id", s.id).throwOnError();
    const row = existing.find((x) => x.id === s.id)!;
    keys.delete(row.external_uid);
    row.external_uid = k;
    keys.add(k);
    incoming.set(k, { ...e, checkIn: row.check_in, summary: row.summary });
  }
  // Un cierre largo del extranet cuyo final corre cada día es el mismo cierre: se actualiza en lugar de dejar una fila por día.
  for (const [k, e] of incoming) {
    if (keys.has(k) || nightsBetween(e.checkIn, e.checkOut) <= LONG_CLOSURE) continue;
    const row = existing.find(
      (s) =>
        adopt(s) && !s.reservation_code && uidOf(s.external_uid) === e.uid && s.check_in === e.checkIn && nightsBetween(s.check_in, s.check_out) > LONG_CLOSURE,
    );
    if (!row) continue;
    await sb.from("channel_stays").update({ external_uid: k, check_out: e.checkOut }).eq("id", row.id).throwOnError();
    keys.delete(row.external_uid);
    keys.add(k);
    Object.assign(row, { external_uid: k, check_out: e.checkOut });
  }
  const byKey = new Map<string, StayRow>(existing.map((s) => [s.external_uid, s]));

  const fresh = [...incoming].filter(([k]) => {
    const prev = byKey.get(k);
    return !prev || !!prev.removed_at;
  });
  const renamed = [...incoming].filter(([k, e]) => {
    const prev = byKey.get(k);
    return prev && !prev.removed_at && prev.summary !== e.summary;
  });

  const gone = existing.filter((s) => !s.removed_at && s.check_out > today && !incoming.has(s.external_uid));
  const echoes = existing.filter((s) => s.echo && !s.removed_at && !s.reservation_code && s.check_out > today && incoming.has(s.external_uid));
  const datesOf = (s: StayRow) => ({ checkIn: s.check_in, checkOut: s.check_out });

  // Lo ocupado en el panel en todas las noches que se van a comparar.
  const compared = [...fresh.map(([, e]) => e), ...[...gone, ...echoes].map(datesOf)];
  const busy = compared.length
    ? await panelBusy(
        sb,
        cal,
        compared.reduce((m, x) => (x.checkIn < m ? x.checkIn : m), compared[0].checkIn),
        compared.reduce((m, x) => (x.checkOut > m ? x.checkOut : m), compared[0].checkOut),
      )
    : [];
  const review = async (title: string, body: string, code: string | null = null) => {
    result.reviews++;
    await notify(sb, "channel_review", `${title} · ${label}`, body, code);
  };

  if (fresh.length || renamed.length) {
    // Mientras Booking no haya leído el enlace del panel (al conectar la cabaña), lo que ya está ocupado en el panel son
    // las mismas reservas, que ya estaban en los dos lados: no se avisa. Después, solo es eco si el panel ya lo tenía
    // cuando Booking lo leyó; si lo ocupó después, Booking lo vendió sin saberlo: posible sobreventa.
    const fetched = cal.last_fetched_at ? Date.parse(cal.last_fetched_at) : Infinity;
    const isEcho = (e: IcsEvent) => {
      for (let d = e.checkIn; d < e.checkOut; d = addDays(d, 1)) if (!busy.some((b) => b.from <= d && d < b.to && Date.parse(b.at) < fetched)) return false;
      return true;
    };
    // Lo nuevo que hay que mirar en el extranet: noches que se sumaron a una estadía, o una publicada donde el panel ya tenía
    // algo que no es esa misma reserva de Booking. Booking no devuelve los cierres del panel, así que lo segundo suele ser
    // una reserva real.
    const reviewFresh = (e: IcsEvent, echo: boolean, link: string | null): { kind: ChannelReview | null; note: string } => {
      const none = { kind: null, note: "" };
      if (e.checkOut <= today || nightsBetween(e.checkIn, e.checkOut) > LONG_CLOSURE) return none;
      const added = isPart(e.uid) ? [{ from: e.checkIn, to: e.checkOut }] : addedNights(e, gone.map(datesOf), today);
      if (added.length && !link)
        return {
          kind: "grown",
          note: `Booking sumó las noches ${spans(added)} a una estadía que ya tenía. Booking une las reservas seguidas: puede ser otro huésped, o el mismo que amplió.`,
        };
      const others = busy.filter((b) => !b.booking && overlaps({ from: e.checkIn, to: e.checkOut }, b));
      if (echo && !link && others.length && cal.last_fetched_at)
        return {
          kind: "overlap",
          note: `Booking publica esta estadía, pero el panel ya tenía esas noches con ${who(others)}. Puede ser una reserva que no está en el panel.`,
        };
      return none;
    };
    const known = existing.map((s) => ({ externalUid: s.external_uid, checkIn: s.check_in, checkOut: s.check_out, reservationCode: s.reservation_code }));
    const rows = [
      ...fresh.map(([k, e]) => {
        const link = linkFor(k, e, known, today);
        const echo = !link && isEcho(e); // enlazada, es la reserva de Booking: nunca un eco
        return { k, e, echo, link, at: null as string | null, ...reviewFresh(e, echo, link) };
      }),
      ...renamed.map(([k, e]) => {
        const p = byKey.get(k)!;
        return { k, e, echo: p.echo, link: p.reservation_code, at: p.reviewed_at, kind: p.review_kind as ChannelReview | null, note: p.review_note };
      }),
    ];
    // Una reserva solo puede estar enlazada a una estadía: si pasa a la nueva, la anterior la suelta antes de guardar.
    const handed = existing.filter((s) => s.reservation_code && rows.some((r) => r.link === s.reservation_code && r.k !== s.external_uid));
    for (const s of handed) await sb.from("channel_stays").update({ reservation_code: null }).eq("id", s.id).throwOnError();
    const { error: saveError } = await sb.from("channel_stays").upsert(
      rows.map(({ k, e, echo, link, at, kind, note }) => ({
        calendar_id: cal.id,
        cabin_type_id: cal.cabin_type_id,
        unit: cal.unit,
        external_uid: k,
        check_in: e.checkIn,
        check_out: e.checkOut,
        summary: e.summary,
        echo,
        reservation_code: link,
        removed_at: null,
        review_kind: kind,
        review_note: note.slice(0, 400),
        reviewed_at: at,
      })),
      { onConflict: "calendar_id,external_uid" },
    );
    if (saveError) {
      for (const s of handed) await sb.from("channel_stays").update({ reservation_code: s.reservation_code }).eq("id", s.id);
      throw saveError;
    }
    for (const { k, e, kind, note, link } of rows.slice(0, fresh.length)) {
      if (kind) await review(kind === "grown" ? "Booking sumó noches a una estadía" : "Booking publica noches ya ocupadas", note);
      else if (link && byKey.get(k)?.reservation_code === link && e.checkOut > today)
        await notify(
          sb,
          "channel_review",
          `Booking volvió a publicar la reserva · ${link}`,
          `La ${label} del ${fmtDate(e.checkIn)} al ${fmtDate(e.checkOut)} está otra vez en Booking y sigue enlazada a ${link}. Comprueba en el extranet que sea el mismo huésped.`,
          link,
        );
    }

    // Posibles sobreventas: fechas nuevas de Booking (no ecos, aún sin terminar) sobre reservas del panel. Las enlazadas a
    // una noche de Booking son esa misma estadía.
    const linked = new Set([...existing.flatMap((s) => s.reservation_code ?? []), ...rows.flatMap((r) => r.link ?? [])]);
    const warned = new Set<string>();
    for (const { e, echo } of rows.slice(0, fresh.length)) {
      if (echo || e.checkOut <= today) continue;
      for (const b of busy) {
        if (!b.code || warned.has(b.code) || !(b.from < e.checkOut && e.checkIn < b.to) || linked.has(b.code)) continue;
        warned.add(b.code);
        result.conflicts.push(b.code);
        await notify(
          sb,
          "channel_conflict",
          `Posible sobreventa con Booking.com · ${b.code}`,
          `Booking ocupó la ${label} del ${fmtDate(e.checkIn)} al ${fmtDate(e.checkOut)}, donde está la reserva ${b.code}. Revisa en el extranet si es una reserva nueva y mueve una de las dos: en Inicio están las cabañas libres para reubicar.`,
          b.code,
        );
      }
    }
  }

  // Lo que ya no viene. Sin reserva enlazada queda «por revisar», si de verdad se perdió alguna noche.
  const incomingEvents = [...incoming.values()];
  if (gone.length) {
    const removed_at = new Date().toISOString();
    const reviewed = gone.flatMap((s) => {
      const r = s.reservation_code ? null : reviewGone(datesOf(s), incomingEvents, busy, today);
      return r ? [{ s, r }] : [];
    });
    const plain = gone.filter((s) => !reviewed.some((x) => x.s.id === s.id)).map((s) => s.id);
    if (plain.length)
      await sb.from("channel_stays").update({ removed_at, review_kind: null, review_note: "", reviewed_at: null }).in("id", plain).throwOnError();
    for (const { s, r } of reviewed) {
      await sb
        .from("channel_stays")
        .update({ removed_at, review_kind: r.kind, review_note: r.note.slice(0, 400), reviewed_at: null })
        .eq("id", s.id)
        .throwOnError();
      await review(r.kind === "hidden" ? "Booking escondió una estadía" : "Booking quitó una estadía", r.note);
    }
  }

  // Un eco cuyas noches el panel ya no ocupa del todo (se canceló o se movió lo que había): vuelve a ocupar y a verse.
  const shown = echoes.filter((s) => subtractNights({ from: s.check_in < today ? today : s.check_in, to: s.check_out }, busy).length);
  if (shown.length)
    await sb
      .from("channel_stays")
      .update({ echo: false, review_kind: null, review_note: "", reviewed_at: null })
      .in(
        "id",
        shown.map((s) => s.id),
      )
      .throwOnError();

  await linkReservations(sb, cal, label, result);

  // Noches enlazadas que ya no vienen: si Booking solo recortó las pasadas, nada; si cambió las fechas o ya no la publica,
  // se avisa. Si ya no la publica, se cancela sola al terminar la lectura (cancelGoneBookingReservations).
  for (const s of gone) {
    const code = s.reservation_code;
    if (!code) continue;
    const g = goneKind({ externalUid: s.external_uid, checkIn: s.check_in, checkOut: s.check_out, reservationCode: code }, incomingEvents, today);
    if (g.kind === "trimmed") continue;
    const nights = `la ${label} del ${fmtDate(s.check_in)} al ${fmtDate(s.check_out)}`;
    if (g.kind === "changed")
      await notify(
        sb,
        "channel_cancelled",
        `Booking cambió las fechas · ${code}`,
        `La reserva de Booking enlazada a ${code} pasó de ${nights} al ${fmtDate(g.checkIn)} – ${fmtDate(g.checkOut)}. Revisa el extranet y ajusta la reserva en el panel.`,
        code,
      );
    // missing: Booking la canceló. La cancela cancelGoneBookingReservations, sin aviso, al terminar la lectura.
  }

  result.added += fresh.length;
  result.removed += gone.length;
}

// Una estadía publicada por Booking con las mismas fechas que una reserva de Booking del panel, en la misma cabaña, es esa
// reserva: se enlaza. Así el panel deja de cerrársela a Booking y se entera si cambia o se cancela.
async function linkReservations(sb: Db, cal: CalendarRow, label: string, result: ChannelSyncResult) {
  const reservations = await unlinkedBookingReservations(sb, cal);
  if (!reservations.length) return;
  const { data: stays } = await sb
    .from("channel_stays")
    .select("id, check_in, check_out")
    .eq("calendar_id", cal.id)
    .is("removed_at", null)
    .is("reservation_code", null)
    .gt("check_out", todayISO())
    .throwOnError();
  for (const s of stays) {
    const r = reservationOf({ checkIn: s.check_in, checkOut: s.check_out }, reservations);
    if (!r) continue;
    const { data } = await sb
      .from("channel_stays")
      .update({ reservation_code: r.code, echo: false, review_kind: null, review_note: "", reviewed_at: null })
      .eq("id", s.id)
      .is("reservation_code", null)
      .select("id")
      .throwOnError();
    if (!data.length) continue;
    reservations.splice(reservations.indexOf(r), 1);
    result.linked++;
    await notify(
      sb,
      "channel_review",
      `Booking publica la reserva · ${r.code}`,
      `La ${label} ${span({ from: s.check_in, to: s.check_out })} quedó enlazada a ${r.code}, que tiene las mismas fechas. Si en el extranet es otro huésped, revísala.`,
      r.code,
    );
  }
}

// Lee un calendario de Booking y actualiza sus fechas. Si falla no borra nada (la disponibilidad queda como estaba).
async function syncCalendar(sb: Db, cal: CalendarRow, notifyErrors: boolean): Promise<ChannelSyncResult> {
  const result: ChannelSyncResult = { calendarId: cal.id, ok: true, events: 0, added: 0, removed: 0, linked: 0, reviews: 0, conflicts: [], cancelled: [] };
  const today = todayISO();
  const label = cal.label || `cabaña ${cal.unit}`;
  let received: IcsEvent[] = [];
  let eventsKey = cal.last_events_key;
  try {
    received = await fetchIcs(cal.import_url!);
    const events = received.filter(
      (e) => e.checkOut > addDays(today, -HISTORY_DAYS) && e.checkIn < addDays(today, HORIZON_DAYS) && nightsBetween(e.checkIn, e.checkOut) <= MAX_NIGHTS,
    );
    result.events = events.length;
    await applyStays(sb, cal, events, label, result);
    eventsKey = createHash("sha256").update(received.map(keyOf).sort().join("\n")).digest("hex");
    await sb
      .from("channel_calendars")
      .update({ last_synced_at: new Date().toISOString(), last_status: "ok", last_error: "", last_event_count: events.length, last_events_key: eventsKey })
      .eq("id", cal.id)
      .throwOnError();
  } catch (e) {
    const message = errorText(e).slice(0, 500);
    console.error(`Calendario de Booking ${cal.label || cal.id}:`, e);
    Object.assign(result, { ok: false, error: message });
    await sb.from("channel_calendars").update({ last_status: "error", last_error: message }).eq("id", cal.id);
    // Se avisa una vez, cuando un calendario que funcionaba deja de leerse (los errores al enlazarlo se ven en el panel).
    if (notifyErrors && cal.last_status === "ok")
      await notify(
        sb,
        "channel_sync_failed",
        `No se pudo leer Booking.com · ${label}`,
        `${message} Mientras tanto, las fechas de Booking quedan como en la última lectura.`,
        null,
      ).catch(() => {});
  }
  await logRun(sb, cal, received, eventsKey, result);
  return result;
}

// Los errores de la base no son instancias de Error: sin esto quedaría «[object Object]» en el panel y en el historial.
const errorText = (e: unknown) => (e as { message?: string } | null)?.message || String(e);

// Historial: solo las lecturas que dicen algo nuevo (cambió lo que manda Booking, falló, se recuperó o cambió el panel). De
// las demás queda last_synced_at. Si no se puede guardar, la lectura vale igual.
async function logRun(sb: Db, cal: CalendarRow, received: IcsEvent[], eventsKey: string | null, r: ChannelSyncResult) {
  const before = cal.last_status;
  const news = r.ok
    ? before !== "ok" || eventsKey !== cal.last_events_key || r.added + r.removed + r.linked + r.reviews > 0
    : before !== "error" || cal.last_error !== r.error;
  if (!news) return;
  const { error } = await sb.from("channel_sync_runs").insert({
    calendar_id: cal.id,
    ok: r.ok,
    error: r.error ?? "",
    received: received.length,
    discarded: r.ok ? received.length - r.events : 0,
    added: r.added,
    removed: r.removed,
    linked: r.linked,
    reviews: r.reviews,
    events: received.map(({ uid, checkIn, checkOut }) => ({ uid, checkIn, checkOut })),
  });
  if (error) console.error("Historial de lecturas de Booking:", error.message);
}

// Últimas lecturas con novedades, para el panel.
export async function recentRuns(limit = 40): Promise<ChannelSyncRun[]> {
  const { data, error } = await createServiceClient()
    .from("channel_sync_runs")
    .select("id, calendar_id, ran_at, ok, error, received, discarded, added, removed, linked, reviews")
    .order("ran_at", { ascending: false })
    .limit(limit);
  if (error) {
    if (isMissingTable(error)) return [];
    throw error;
  }
  return data.map((r) => ({
    id: r.id,
    calendarId: r.calendar_id,
    at: r.ran_at,
    ok: r.ok,
    error: r.error,
    received: r.received,
    discarded: r.discarded,
    added: r.added,
    removed: r.removed,
    linked: r.linked,
    reviews: r.reviews,
  }));
}

// Lee los calendarios enlazados que no se leyeron en los últimos `minAgeMs` (todos o uno).
export async function syncCalendars(opts: { minAgeMs: number; notifyErrors: boolean; calendarId?: string }): Promise<ChannelSyncResult[]> {
  const sb = createServiceClient();
  let q = sb.from("channel_calendars").select("*").not("import_url", "is", null);
  if (opts.calendarId) q = q.eq("id", opts.calendarId);
  const { data, error } = await q;
  if (error) {
    if (isMissingTable(error)) return [];
    throw error;
  }
  const due = data.filter((c) => !c.sync_started_at || Date.parse(c.sync_started_at) < Date.now() - opts.minAgeMs);
  const mine = (await Promise.all(due.map(async (c) => ((await claim(sb, c, opts.minAgeMs)) ? c : null)))).filter((c) => c !== null);
  const results = await Promise.all(mine.map((c) => syncCalendar(sb, c, opts.notifyErrors)));
  if (results.length) {
    try {
      const cancelled = await cancelGoneBookingReservations(sb);
      if (cancelled.length && results[0]) results[0].cancelled.push(...cancelled);
    } catch (e) {
      console.error("Cancelar reservas que Booking ya no publica:", e);
    }
  }
  return results;
}

const CANCELLABLE = ["pending_deposit", "confirmed", "rescheduled"] as const;

// Reservas de Booking que Booking ya no publica (cancelledByBooking): se cancelan solas, sin aviso, y dejan de verse en
// «Booking ya no las publica». Booking no recibe correo del panel (las importadas no escriben al huésped). Queda una nota
// en la reserva y el aviso de «Reserva cancelada» que crea la base se marca como leído.
async function cancelGoneBookingReservations(sb: Db): Promise<string[]> {
  const today = todayISO();
  const [{ data: rs }, { data: stays }, { data: cals }] = await Promise.all([
    sb
      .from("reservations")
      .select("code, check_in, check_out, cabin_type_id, unit, external_ref, group_code")
      .eq("channel", "Booking.com")
      .is("group_code", null)
      .in("status", CANCELLABLE)
      .gte("check_in", today)
      .throwOnError(),
    sb.from("channel_stays").select("cabin_type_id, unit, check_in, check_out, reservation_code, removed_at").gt("check_out", today).throwOnError(),
    sb.from("channel_calendars").select("cabin_type_id, unit, last_status").not("import_url", "is", null).throwOnError(),
  ]);
  const synced = new Set(cals.filter((c) => c.last_status === "ok").map((c) => `${c.cabin_type_id}|${c.unit}`));
  const codes = cancelledByBooking(
    rs.map((r) => ({ code: r.code, checkIn: r.check_in, checkOut: r.check_out, cabinTypeId: r.cabin_type_id, unit: r.unit, externalRef: r.external_ref })),
    stays.map((s) => ({
      cabinTypeId: s.cabin_type_id,
      unit: s.unit,
      checkIn: s.check_in,
      checkOut: s.check_out,
      reservationCode: s.reservation_code,
      removedAt: s.removed_at,
    })),
    synced,
    today,
  );
  const done: string[] = [];
  for (const code of codes) {
    // Solo si sigue en un estado cancelable: si alguien la tocó mientras tanto, no se pisa.
    const { data } = await sb.from("reservations").update({ status: "cancelled" }).eq("code", code).in("status", CANCELLABLE).select("code").throwOnError();
    if (!data.length) continue;
    done.push(code);
    await sb
      .from("reservation_notes")
      .insert({ reservation_code: code, text: "Cancelada automáticamente: Booking dejó de publicar sus noches (se canceló en Booking)." })
      .throwOnError();
    await sb
      .from("admin_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("reservation_code", code)
      .in("kind", ["reservation_cancelled", "channel_cancelled"])
      .is("read_at", null)
      .throwOnError();
  }
  return done;
}

/* ───────────── Calendario que importa Booking ───────────── */

// Noches ocupadas de la cabaña desde ayer: reservas activas y bloqueos. Nunca las que vienen de Booking: ni sus noches sin
// datos ni las reservas que Booking ya tiene en esta cabaña (ownedByBooking). Sin datos personales.
export async function exportCalendar(token: string, base: string): Promise<string | null> {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  const sb = createServiceClient();
  const { data: cal, error } = await sb.from("channel_calendars").select("*").eq("export_token", token).maybeSingle();
  if (error) {
    if (isMissingTable(error)) return null;
    throw error;
  }
  if (!cal) return null;
  const since = addDays(todayISO(), -1);
  // La hora se toma antes de leer: todo lo ocupado hasta ese momento va en este calendario (así se reconocen los ecos).
  const fetchedAt = new Date().toISOString();
  const [{ data: rs }, { data: bs }, { data: own }, unlinked] = await Promise.all([
    sb
      .from("reservations")
      .select("code, check_in, check_out")
      .eq("cabin_type_id", cal.cabin_type_id)
      .eq("unit", cal.unit)
      .in("status", BLOCKING_STATUSES)
      .gt("check_out", since)
      .throwOnError(),
    sb.from("blocks").select("from_date, to_date").eq("cabin_type_id", cal.cabin_type_id).eq("unit", cal.unit).gte("to_date", since).throwOnError(),
    // Reservas que vienen de este mismo calendario de Booking: Booking ya las tiene y, si el panel se las cerrara, dejaría
    // de publicarlas (y el panel no sabría si se cancelaron).
    sb
      .from("channel_stays")
      .select("reservation_code, check_in, check_out, removed_at")
      .eq("calendar_id", cal.id)
      .or(`reservation_code.not.is.null,check_out.gt.${since}`)
      .throwOnError(),
    unlinkedBookingReservations(sb, cal),
  ]);
  const fromBooking = ownedByBooking(
    own.map((s) => ({ checkIn: s.check_in, checkOut: s.check_out, reservationCode: s.reservation_code, removedAt: s.removed_at })),
    unlinked,
  );
  // Se anota la descarga (el panel muestra cuándo Booking leyó el panel por última vez); si falla, igual se sirve.
  await sb.from("channel_calendars").update({ last_fetched_at: fetchedAt }).eq("id", cal.id);

  const nights = new Set<string>();
  const mark = (from: string, to: string) => {
    for (let d = from < since ? since : from; d < to; d = addDays(d, 1)) nights.add(d);
  };
  for (const r of rs) if (!fromBooking.has(r.code)) mark(r.check_in, r.check_out);
  for (const b of bs) mark(b.from_date, addDays(b.to_date, 1));
  const host = new URL(base).host;
  const events: IcsEvent[] = [];
  for (const night of [...nights].sort()) {
    const prev = events.at(-1);
    if (prev && prev.checkOut === night) prev.checkOut = addDays(night, 1);
    else events.push({ uid: "", checkIn: night, checkOut: addDays(night, 1), summary: "No disponible" });
  }
  for (const e of events) e.uid = `cerrado-${cal.id.slice(0, 8)}-${e.checkIn}@${host}`;
  return buildIcs(events, { name: `${config.name} · ${cal.label}`, prodId: `-//${config.name}//Disponibilidad//ES` });
}
