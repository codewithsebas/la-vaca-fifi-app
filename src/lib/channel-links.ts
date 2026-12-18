// Noches de Booking enlazadas a una reserva del panel (la reserva que se creó al completar los datos del huésped).
//
// El calendario iCal de Booking no dice si una noche desapareció por una cancelación o porque Booking la esconde: cuando
// el panel le cierra una noche (su propio calendario), Booking deja de publicar ahí sus reservas. Por eso el panel no le
// publica a Booking las reservas enlazadas (channels.ts → exportCalendar). Así, cuando Booking deja de publicar una noche
// enlazada es porque se canceló, y la reserva se cancela sola (cancelledByBooking, al final de este archivo).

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
// Lo mismo con una estadía ya enlazada a una reserva a la que Booking le suma noches (otra reserva pegada, o el huésped
// amplió): la enlazada conserva sus noches y las nuevas llegan aparte. Si se dejaran en la enlazada, que no ocupa por su
// cuenta, esas noches se verían libres en el panel y en la web.

const PART = /#\d{4}-\d{2}-\d{2}$/;
export const isPart = (externalUid: string) => PART.test(uidOf(externalUid));

/** Los eventos de Booking con las estadías divididas en sus partes. Un evento sin partes guardadas queda igual. */
export function expandParts<E extends Nights>(events: E[], existing: (Stay & { removedAt: string | null })[], today: string): E[] {
  // Una parte que Booking quitó solo cuenta si sigue enlazada: si vuelve, recupera su reserva.
  const parts = existing.filter((s) => s.reservationCode || (isPart(s.externalUid) && !s.removedAt));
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

// ── Ninguna noche desaparece sin explicación ─────────────────────────────────────────────────────────────────────────
// Booking quita de su calendario las noches que el panel le cierra, aunque tengan una reserva suya, y une las reservas
// seguidas. Estas reglas comparan noches (no claves) para saber qué se perdió, qué se sumó y qué reserva ya es de Booking.

export type NightRange = { from: string; to: string }; // `to` exclusivo, como las salidas

/** Los tramos de `range` que ninguno de `taken` cubre. */
export function subtractNights(range: NightRange, taken: NightRange[]): NightRange[] {
  const out: NightRange[] = [];
  let at = range.from;
  for (const t of [...taken].sort((a, b) => a.from.localeCompare(b.from))) {
    if (t.to <= at || t.from >= range.to) continue;
    if (t.from > at) out.push({ from: at, to: t.from });
    at = t.to;
  }
  if (at < range.to) out.push({ from: at, to: range.to });
  return out;
}

type Dates = Pick<Nights, "checkIn" | "checkOut">;
const rangeOf = (x: Dates): NightRange => ({ from: x.checkIn, to: x.checkOut });

/** Noches de hoy en adelante de una estadía que Booking quitó y que no vienen en ningún otro evento de esa cabaña. */
export function lostNights(stay: Dates, incoming: Dates[], today: string): NightRange[] {
  const from = stay.checkIn < today ? today : stay.checkIn;
  return from < stay.checkOut ? subtractNights({ from, to: stay.checkOut }, incoming.map(rangeOf)) : [];
}

/** Noches que `e` suma a las estadías más cortas que reemplaza (Booking unió otra reserva, o el huésped amplió). */
export function addedNights(e: Dates, replaced: Dates[], today: string): NightRange[] {
  const inside = replaced.filter((s) => s.checkOut <= e.checkOut && s.checkOut > e.checkIn && (s.checkIn >= e.checkIn || e.checkIn <= today));
  return inside.length ? subtractNights(rangeOf(e), inside.map(rangeOf)) : [];
}

// Reserva del panel que vino de Booking (canal Booking.com), activa y sin estadía enlazada.
type BookingReservation = Dates & { code: string };
type SavedStay = Dates & { reservationCode: string | null; removedAt: string | null };

/** La reserva de Booking que es esta estadía: misma cabaña (quien llama ya filtró) y las mismas fechas. */
export const reservationOf = (stay: Dates, reservations: BookingReservation[]) =>
  reservations.find((r) => r.checkIn === stay.checkIn && r.checkOut === stay.checkOut);

/**
 * Reservas que Booking ya tiene en esta cabaña, así que el panel no se las cierra (Booking las escondería). Solo con
 * prueba: están enlazadas a una estadía de este calendario, o Booking publica aquí ahora mismo esas fechas. Una estadía
 * sin enlace que Booking ya quitó no prueba nada: pudo ser de otro huésped, o la reserva estar entonces en otra cabaña.
 * Sin prueba se siguen cerrando: es peor una sobreventa.
 */
export function ownedByBooking(stays: SavedStay[], reservations: BookingReservation[]): Set<string> {
  const own = new Set(stays.flatMap((s) => s.reservationCode ?? []));
  for (const s of stays) {
    if (s.reservationCode || s.removedAt) continue;
    const r = reservationOf(s, reservations);
    if (r) own.add(r.code);
  }
  return own;
}

// ── Cancelaciones de Booking ─────────────────────────────────────────────────────────────────────────────────────────
// Una reserva de Booking del panel se cancela sola cuando Booking dejó de publicar sus noches. Desde que el panel no le
// cierra a Booking sus propias reservas (ownedByBooking), Booking ya no las esconde: si desaparecen, se cancelaron.
// Por seguridad solo se cancela con prueba: la cabaña se leyó bien en la última lectura, la reserva no ha llegado, no
// tiene ninguna estadía de Booking activa enlazada y ninguna estadía activa de su cabaña cae sobre sus noches. Además:
//   - estaba enlazada a una estadía que Booking quitó, o
//   - es otra cabaña de la misma reserva de Booking (mismo número) que una de las anteriores.

export type GoneCandidate = { code: string; checkIn: string; checkOut: string; cabinTypeId: string; unit: number | null; externalRef: string | null };
export type GoneStay = { cabinTypeId: string; unit: number; checkIn: string; checkOut: string; reservationCode: string | null; removedAt: string | null };

/** El número de la reserva de Booking sin prefijo ni el «-2», «-3» de sus otras cabañas. */
export const bookingNumberOf = (ref: string | null) => {
  const n = (ref ?? "")
    .trim()
    .replace(/^booking:/, "")
    .replace(/-\d+$/, "");
  return n || null;
};

/** Códigos de las reservas de Booking que Booking ya no publica y se cancelan solas. `synced`: «cabaña|unidad» leídas bien. */
export function cancelledByBooking(reservations: GoneCandidate[], stays: GoneStay[], synced: Set<string>, today: string): string[] {
  const lost = (r: GoneCandidate) =>
    r.checkIn >= today &&
    r.unit !== null &&
    synced.has(`${r.cabinTypeId}|${r.unit}`) &&
    !stays.some((s) => !s.removedAt && s.reservationCode === r.code) &&
    !stays.some((s) => !s.removedAt && s.cabinTypeId === r.cabinTypeId && s.unit === r.unit && s.checkIn < r.checkOut && r.checkIn < s.checkOut);
  const candidates = reservations.filter(lost);
  const direct = candidates.filter((r) => stays.some((s) => s.removedAt && s.reservationCode === r.code));
  const numbers = new Set(direct.flatMap((r) => bookingNumberOf(r.externalRef) ?? []));
  const siblings = candidates.filter((r) => !direct.includes(r) && numbers.has(bookingNumberOf(r.externalRef) ?? ""));
  return [...direct, ...siblings].map((r) => r.code);
}
