// Cuando Booking deja de ocupar una noche enlazada a una reserva del panel, ¿se cancela sola o se avisa al equipo?
// El iCal no distingue una cancelación de un cambio, así que solo se cancela sola cuando no hay dudas. Si hay alguna, se
// avisa como antes y lo decide el equipo.
import type { ReservationStatus } from "@/lib/types";

// Más de estas en una sola lectura de una cabaña huele a un error de Booking o a un calendario reconfigurado: no se
// cancela nada solo.
export const MAX_AUTO_CANCEL = 2;

const CANCELLABLE: ReservationStatus[] = ["pending_deposit", "confirmed", "rescheduled"];

export type GoneLinkedStay = { externalUid: string; reservationCode: string };
export type LinkedReservation = {
  code: string;
  status: ReservationStatus;
  checkIn: string;
  paid: number;
  groupCode: string | null;
  channel: string;
};
export type KeepReason = "too_many" | "modified" | "not_found" | "not_booking" | "status" | "started" | "paid" | "group";
export type CancelDecision = { code: string; cancel: true } | { code: string; cancel: false; reason: KeepReason };

// La clave de cada noche es «UID|entrada|salida» (channels.ts): el mismo UID con otras fechas es un cambio de Booking.
export const uidOf = (externalUid: string) => externalUid.split("|")[0];

export function decideChannelCancellations(
  gone: GoneLinkedStay[],
  incomingUids: Set<string>,
  reservations: LinkedReservation[],
  today: string,
  // Booking trajo fechas nuevas en esta misma cabaña y lectura: puede ser la misma reserva con otras fechas.
  addedNights = false,
): CancelDecision[] {
  const tooMany = gone.length > MAX_AUTO_CANCEL;
  return gone.map(({ externalUid, reservationCode: code }): CancelDecision => {
    const keep = (reason: KeepReason): CancelDecision => ({ code, cancel: false, reason });
    if (tooMany) return keep("too_many");
    if (addedNights || incomingUids.has(uidOf(externalUid))) return keep("modified");
    const r = reservations.find((x) => x.code === code);
    if (!r) return keep("not_found");
    if (r.channel !== "Booking.com") return keep("not_booking");
    if (!CANCELLABLE.includes(r.status)) return keep("status");
    if (r.checkIn < today) return keep("started");
    if (r.paid > 0) return keep("paid");
    if (r.groupCode) return keep("group");
    return { code, cancel: true };
  });
}

// Por qué no se canceló sola (va en el aviso al equipo).
export const KEEP_REASON_TEXT: Record<KeepReason, string> = {
  too_many: "No se canceló sola porque Booking quitó varias reservas de golpe.",
  modified: "Parece un cambio de fechas en Booking, no una cancelación.",
  not_found: "",
  not_booking: "No se canceló sola porque la reserva no es del canal Booking.com.",
  status: "No se canceló sola por el estado en que está la reserva.",
  started: "No se canceló sola porque la fecha de llegada ya pasó.",
  paid: "No se canceló sola porque tiene pagos registrados en el panel.",
  group: "No se canceló sola porque es parte de una reserva en grupo.",
};
