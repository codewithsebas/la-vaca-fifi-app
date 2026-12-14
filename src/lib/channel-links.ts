// Noches de Booking enlazadas a una reserva del panel (la reserva que se creó al completar los datos del huésped).
//
// El calendario iCal de Booking no dice si una noche desapareció por una cancelación o porque Booking la esconde: cuando
// el panel le cierra una noche (su propio calendario), Booking deja de publicar ahí sus reservas. Por eso el panel no le
// publica a Booking las reservas enlazadas (channels.ts → exportCalendar) y nunca cancela solo una reserva: cuando Booking
// deja de publicar una noche enlazada, avisa y la reserva aparece en «Booking ya no la publica» para que el equipo la
// revise en el extranet y la cancele con un clic.

// La clave de cada noche es «UID|entrada|salida» (channels.ts). Booking calcula el UID con la fecha de entrada: la misma
// entrada con otra salida es la misma reserva con otras fechas, y cuando recorta las noches que ya pasaron (cada día, en
// una estadía en curso) el UID cambia.
export const uidOf = (externalUid: string) => externalUid.split("|")[0];

type Stay = { externalUid: string; checkIn: string; checkOut: string; reservationCode: string | null };
type Nights = { uid: string; checkIn: string; checkOut: string };

// La noche `e` es la misma reserva de Booking que la noche guardada `s`: Booking recortó las noches pasadas (misma salida,
// entrada posterior y ya llegada) o cambió la salida (mismo UID, es decir, misma entrada).
const continues = (s: Stay, e: Nights, today: string) =>
  (e.checkOut === s.checkOut && e.checkIn > s.checkIn && e.checkIn <= today) || e.uid === uidOf(s.externalUid);

// Estadía guardada que Booking solo recortó (quitó las noches que ya pasaron): la misma salida, una entrada posterior que
// ya llegó y ninguna otra noche nueva. Se conserva entera, con su entrada original, en lugar de cambiarla por la recortada.
export function trimmedFrom<T extends Stay>(e: Nights, candidates: T[], today: string): T | undefined {
  return candidates.find((s) => e.checkOut === s.checkOut && e.checkIn > s.checkIn && e.checkIn <= today);
}

// Reserva a la que queda enlazada una noche que llega de Booking: la que ya tenía esa misma clave o la de la noche enlazada
// que continúa (recortada o con otra salida).
export function linkFor(key: string, e: Nights, existing: Stay[], today: string): string | null {
  const same = existing.find((s) => s.externalUid === key);
  if (same) return same.reservationCode;
  return existing.find((s) => s.reservationCode && continues(s, e, today))?.reservationCode ?? null;
}

// Qué pasó con una noche enlazada que ya no viene con la misma clave:
//   trimmed: Booking solo quitó las noches que ya pasaron; nada que avisar.
//   changed: la misma reserva de Booking sigue, con otra salida; hay que revisar las fechas del panel.
//   missing: Booking ya no la publica (cancelada, o escondida porque el panel cierra esas noches).
export type GoneKind = { kind: "trimmed" } | { kind: "changed"; checkIn: string; checkOut: string } | { kind: "missing" };

export function goneKind(stay: Stay, incoming: Nights[], today: string): GoneKind {
  const next = incoming.find((e) => continues(stay, e, today));
  if (!next) return { kind: "missing" };
  if (next.checkOut === stay.checkOut && next.checkIn > stay.checkIn) return { kind: "trimmed" };
  return { kind: "changed", checkIn: next.checkIn, checkOut: next.checkOut };
}

// ── Estadías divididas ───────────────────────────────────────────────────────────────────────────────────────────────
// Booking une en su calendario las reservas seguidas de una cabaña. Cuando el equipo completa solo unas noches, la estadía
// queda guardada en partes (complete_channel_stay), con «UID#primera noche» en lugar del UID. Booking la sigue mandando
// unida: antes de comparar, cada evento se cambia por sus partes guardadas, y lo que sobre llega como una parte nueva.

const PART = /#\d{4}-\d{2}-\d{2}$/;
export const isPart = (externalUid: string) => PART.test(uidOf(externalUid));

/** Los eventos de Booking con las estadías divididas en sus partes. Un evento sin partes guardadas queda igual. */
export function expandParts<E extends Nights>(events: E[], existing: (Stay & { removedAt: string | null })[], today: string): E[] {
  // Una parte que Booking quitó solo cuenta si sigue enlazada: si vuelve, recupera su reserva.
  const parts = existing.filter((s) => isPart(s.externalUid) && (!s.removedAt || s.reservationCode));
  if (!parts.length) return events;
  return events.flatMap((e) => {
    const own = parts
      .filter((p) => {
        // Booking recorta cada día las noches que ya pasaron: la parte en curso se busca por las que le quedan.
        const from = p.checkIn < e.checkIn && e.checkIn <= today ? e.checkIn : p.checkIn;
        return from >= e.checkIn && from < p.checkOut && p.checkOut <= e.checkOut;
      })
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
    if (!own.length) return [e];
    const out: E[] = [];
    const rest = (from: string, to: string) => {
      if (from < to) out.push({ ...e, uid: `${e.uid.replace(PART, "")}#${from}`, checkIn: from, checkOut: to });
    };
    let at = e.checkIn;
    for (const p of own) {
      rest(at, p.checkIn);
      out.push({ ...e, uid: uidOf(p.externalUid), checkIn: p.checkIn, checkOut: p.checkOut });
      if (p.checkOut > at) at = p.checkOut;
    }
    rest(at, e.checkOut);
    return out;
  });
}

/** ¿Esas noches son una parte válida (o toda) de la estadía? */
export const withinStay = (stay: Pick<Nights, "checkIn" | "checkOut">, checkIn: string, checkOut: string) =>
  checkIn >= stay.checkIn && checkOut <= stay.checkOut && checkIn < checkOut;
