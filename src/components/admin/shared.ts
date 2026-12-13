import { cop, dateOf, fmtClock, fmtDate, mask, nightsBetween, plural } from "@/lib/format";
import { fmtArrival } from "@/lib/site";
import type { ApiResult, Reservation } from "@/lib/types";
import type { DayMark } from "@/components/admin/date-picker";
import type { Tone } from "@/components/admin/ui";

// "sáb 13 oct, 3:45 p. m." (fecha límite de una retención).
export const fmtDeadline = (iso: string) => `${fmtDate(dateOf(iso))}, ${fmtClock(iso)}`;

// Confirmación previa a una acción. Puede pedir fechas nuevas, una nota o una casilla, que llegan a run().
export type ConfirmCfg = {
  title: string;
  text: string;
  okLabel: string;
  done: string;
  danger?: boolean;
  reschedule?: boolean;
  ci?: string;
  co?: string;
  marks?: Record<string, DayMark>; // disponibilidad para elegir las fechas nuevas
  note?: string;
  noteLabel?: string; // si existe, se muestra un campo de texto
  noteHint?: string;
  noteRequired?: boolean;
  option?: boolean;
  optionLabel?: string; // si existe, se muestra una casilla
  details?: { k: string; v: string }[]; // resumen de lo que va a pasar
  run: (cf: ConfirmCfg) => Promise<ApiResult<unknown>>;
};

export type Ask = (cfg: ConfirmCfg) => void;

// Fila resumida de una reserva para listas y tablas.
export function rowOf(r: Reservation, cabinLabel: (id: string, unit?: number) => string) {
  return {
    code: r.code,
    name: r.guest.fullName,
    doc: `${r.guest.docType} ${mask(r.guest.docNumber)}`,
    cabin: cabinLabel(r.cabinTypeId, r.unit),
    checkIn: fmtDate(r.checkIn, true),
    checkOut: fmtDate(r.checkOut, true),
    dates: `${fmtDate(r.checkIn)} → ${fmtDate(r.checkOut)}`,
    nights: plural(nightsBetween(r.checkIn, r.checkOut), "noche", "noches"),
    total: cop(r.quote?.total),
    deposit: cop(r.quote?.deposit),
    arrival: r.estimatedArrival ? `llega ${fmtArrival(r.estimatedArrival)}` : "",
  };
}

// Campo compacto del panel (misma pieza .field-input del sitio, variante de densidad).
export const adminInput = "field-input field-compact";

// Nombre de cada correo automático en el panel (el mensaje del equipo se muestra con su asunto).
export const EMAIL_KIND: Record<string, string> = {
  reservation_received: "Reserva recibida",
  reservation_confirmed: "Confirmación de reserva",
  new_reservation: "Aviso de reserva nueva",
  balance_paid: "Pago total recibido",
  reservation_rescheduled: "Reserva reprogramada",
  reservation_moved: "Fechas movidas (sin abono)",
  reservation_cancelled: "Reserva cancelada",
  reservation_expired: "Reserva vencida",
  arrival_reminder: "Recordatorio de llegada",
};

// Reservas que activan acciones operativas (llegan hoy, salen hoy, etc.).
export const ARRIVING = ["pending_deposit", "confirmed", "rescheduled"];
export const DEPARTING = ["checked_in", "confirmed", "rescheduled"];

// Normaliza para buscar sin tildes ni mayúsculas.
export const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Descarga un CSV (separado por ; para que Excel en español lo abra en columnas).
export function csv(rows: (string | number)[][]) {
  const cell = (v: string | number) => {
    const s = String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
}

// Nivel de confianza de la valoración interna de un cliente.
export const TRUST: Record<string, { label: string; tone: Tone }> = {
  sin_evaluar: { label: "Sin evaluar", tone: "neutral" },
  alta: { label: "Confianza alta", tone: "success" },
  media: { label: "Confianza media", tone: "info" },
  baja: { label: "Confianza baja", tone: "warning" },
  no_recomendado: { label: "No recomendado", tone: "danger" },
};
