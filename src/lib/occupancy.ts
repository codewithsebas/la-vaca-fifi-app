// Ocupación por noche: una sola regla para el calendario, el inicio y cualquier resumen del panel.
//
// Una noche es la fecha en que el huésped duerme: una reserva del 11 al 13 ocupa las noches 11 y 12 (la salida no cuenta).
// Un bloqueo del panel incluye su último día. Todo son fechas AAAA-MM-DD en hora de Colombia, sin horas ni zonas.
//   ocupada: una reserva activa o ya finalizada, o una noche de Booking (aunque Booking ya la haya quitado de su calendario
//            después de cumplirse: Booking quita las estadías pasadas).
//   bloqueada: un bloqueo del panel (mantenimiento, uso propio); no se puede vender y no cuenta como capacidad.
import { BLOCKING_STATUSES, isChannelBlock } from "@/lib/booking";
import { addDays } from "@/lib/format";
import type { Block, ChannelStay, Reservation, ReservationStatus } from "@/lib/types";

export const OCCUPYING: ReservationStatus[] = [...BLOCKING_STATUSES, "completed"];

type Src = {
  reservations: Pick<Reservation, "cabinTypeId" | "unit" | "status" | "checkIn" | "checkOut">[];
  blocks: Pick<Block, "cabinTypeId" | "unit" | "from" | "to">[];
  channelStays?: Pick<ChannelStay, "cabinTypeId" | "unit" | "checkIn" | "checkOut" | "echo" | "removedAt" | "reservationCode">[];
};
export type UnitRef = { cabinTypeId: string; unit: number };
export type NightState = "reservation" | "booking" | "block" | "free";

// Fecha (en Colombia) de una marca de tiempo ISO.
const bogotaDay = (iso: string) => new Date(Date.parse(iso) - 5 * 3600e3).toISOString().slice(0, 10);

// Noche de Booking sin datos del huésped (las enlazadas ya ocupan con su reserva; los ecos son cierres del propio panel).
// Si Booking la quitó, cuenta solo si la quitó después de esa noche: antes, fue una cancelación.
export const bookingHolds = (s: NonNullable<Src["channelStays"]>[number], date: string) =>
  !s.echo && !s.reservationCode && s.checkIn <= date && date < s.checkOut && (!s.removedAt || date < bogotaDay(s.removedAt));

export function nightState(src: Src, u: UnitRef, date: string): NightState {
  const mine = (x: UnitRef) => x.cabinTypeId === u.cabinTypeId && x.unit === u.unit;
  if (src.reservations.some((r) => mine(r) && OCCUPYING.includes(r.status) && r.checkIn <= date && date < r.checkOut)) return "reservation";
  if ((src.channelStays ?? []).some((s) => mine(s) && bookingHolds(s, date))) return "booking";
  if (src.blocks.some((b) => mine(b) && b.from <= date && date <= b.to)) return "block";
  return "free";
}

// Noches ocupadas sobre las que se pueden vender (todas menos las bloqueadas) en esas unidades y fechas.
export function occupancyOf(src: Src, units: UnitRef[], dates: string[]) {
  let busy = 0;
  let blocked = 0;
  for (const d of dates)
    for (const u of units) {
      const s = nightState(src, u, d);
      if (s === "block") blocked++;
      else if (s !== "free") busy++;
    }
  const capacity = units.length * dates.length - blocked;
  return { busy, blocked, capacity, free: Math.max(0, capacity - busy), pc: capacity ? Math.round((busy / capacity) * 100) : 0 };
}

// Lo que el calendario dibuja de Booking: sus noches menos las que ya ocupa una reserva del panel en la misma cabaña (la
// reserva manda, como en nightState). Pasa mientras Booking no ha vuelto a leer el calendario del panel: por ejemplo, al
// mover una reserva a una noche que Booking aún publica. Una noche de Booking partida queda en tramos («#1», «#2»…).
export function withoutReservedNights<B extends Pick<Block, "id" | "cabinTypeId" | "unit" | "from" | "to">>(
  blocks: B[],
  reservations: Src["reservations"],
): B[] {
  return blocks.flatMap((b) => {
    if (!isChannelBlock(b)) return [b];
    const held = (d: string) =>
      reservations.some((r) => r.cabinTypeId === b.cabinTypeId && r.unit === b.unit && OCCUPYING.includes(r.status) && r.checkIn <= d && d < r.checkOut);
    const parts: B[] = [];
    let start: string | null = null;
    for (let d = b.from; d <= addDays(b.to, 1); d = addDays(d, 1)) {
      const free = d <= b.to && !held(d);
      if (free && start === null) start = d;
      if (!free && start !== null) {
        parts.push({ ...b, from: start, to: addDays(d, -1) });
        start = null;
      }
    }
    if (parts.length === 1 && parts[0].from === b.from && parts[0].to === b.to) return [b];
    return parts.map((p, i) => ({ ...p, id: i ? `${b.id}#${i}` : b.id }));
  });
}
