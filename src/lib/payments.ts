// Reglas de pago compartidas por el sitio, el panel y el servidor (funciones puras).
// La fuente de verdad son la base de datos y la API: aquí solo se interpreta lo que ya respondieron.
import type { PayMethod, PaymentKind, PaymentStatus, PublicReservation, Quote } from "@/lib/types";

/* ───────────── Pagos que registra el equipo ───────────── */

export const PAY_METHODS: { value: PayMethod; label: string }[] = [
  { value: "cash", label: "Efectivo" },
  { value: "transfer", label: "Transferencia" },
];

// Detalle que queda en el pago: el medio y, si hay, la nota ("Transferencia · Bancolombia, ref. 4521").
export function manualPaymentNote(method: PayMethod | undefined, note: string | undefined) {
  const label = PAY_METHODS.find((m) => m.value === method)?.label ?? "";
  const text = String(note ?? "").trim();
  return [label, text].filter(Boolean).join(" · ").slice(0, 300);
}

// Medio de un pago registrado. Los de antes de existir la columna lo llevan al comienzo del detalle («Transferencia · ref. 4521»);
// null: no se sabe (pagos en línea anteriores, importaciones).
export function payMethodOf(p: { method: string; detail: string }): PayMethod | null {
  const own = PAY_METHODS.find((m) => m.value === p.method);
  const old = PAY_METHODS.find((m) => p.detail === m.label || p.detail.startsWith(`${m.label} `));
  return (own ?? old)?.value ?? null;
}
export const payMethodLabel = (m: PayMethod | null) => PAY_METHODS.find((x) => x.value === m)?.label ?? "Sin medio";

// Lo recibido por cada medio, del que más al que menos (solo los pagos aprobados).
export function paidByMethod(payments: { method: string; detail: string; amount: number; status: PaymentStatus }[]) {
  const by = new Map<PayMethod | null, number>();
  for (const p of payments) if (p.status === "approved") by.set(payMethodOf(p), (by.get(payMethodOf(p)) ?? 0) + p.amount);
  return [...by].map(([method, amount]) => ({ method, label: payMethodLabel(method), amount })).sort((a, b) => b.amount - a.amount);
}

// La nota del equipo sin el medio por delante (el medio se muestra aparte).
export function payNoteOf(p: { method: string; detail: string }) {
  if (p.detail.startsWith("Registrado por el equipo")) return p.detail.slice("Registrado por el equipo".length).trim();
  const m = payMethodOf(p);
  const label = PAY_METHODS.find((x) => x.value === m)?.label ?? "";
  return (label && p.detail.startsWith(label) ? p.detail.slice(label.length) : p.detail).replace(/^ · /, "").trim();
}

/* ───────────── Sin plazo para el abono ───────────── */

// Una reserva sin abono no aparta fechas ni tiene plazo para pagar: sigue pendiente hasta el final de su día de llegada
// (hora de Colombia) y ahí vence. Si otra reserva paga esas fechas antes, la base de datos la corre a las próximas libres.
// La base de datos fija esta misma fecha (trigger reservations_unpaid_until_arrival); aquí se usa para mostrarla.
export function unpaidUntil(checkIn: string) {
  return new Date(Date.parse(`${checkIn}T00:00:00-05:00`) + 864e5).toISOString();
}

// Porcentaje del abono de una reserva según su cotización (el configurado cuando se cotizó; puede ser distinto del actual).
export const depositPctOf = (q: Quote) => (q.total ? Math.round((q.deposit / q.total) * 100) : 0);

type Money = { quote: Quote; paid?: number; depositPaidAt?: string | null };

// Total, lo pagado y lo que falta. Antes del abono, el saldo es el total menos el abono esperado.
export function moneyOf(r: Money) {
  const total = r.quote.total;
  const paid = r.paid ?? 0;
  const due = Math.max(0, total - paid);
  return { total, paid, due, deposit: r.quote.deposit, balance: r.depositPaidAt ? due : r.quote.balance };
}

/**
 * Etapa de la reserva para el huésped:
 * awaiting_deposit   falta el abono o el total: la reserva aún no está confirmada ni aparta las fechas
 * hold_expired       llegó el día de llegada sin abono
 * confirmed          reserva confirmada (si queda saldo, se paga antes de llegar o en recepción)
 * balance_due        en estadía con saldo pendiente
 * paid_in_full       en estadía con todo pagado (el equipo ya puede hacer el check-out)
 * completed / cancelled
 */
export type Stage = "awaiting_deposit" | "hold_expired" | "confirmed" | "balance_due" | "paid_in_full" | "completed" | "cancelled";

type StageInput = Pick<PublicReservation, "status" | "depositDueAt" | "balancePaidAt" | "quote" | "paid" | "depositPaidAt">;

// `now`: hora del servidor ajustada. Un plazo que ya pasó en el reloj se muestra vencido mientras llega la confirmación del servidor.
export function stageOf(r: StageInput, now = Date.now()): Stage {
  switch (r.status) {
    case "pending_deposit":
      return Date.parse(r.depositDueAt) <= now ? "hold_expired" : "awaiting_deposit";
    case "expired":
      return "hold_expired";
    case "confirmed":
    case "rescheduled":
      return "confirmed";
    case "checked_in":
      return r.balancePaidAt || moneyOf(r).due === 0 ? "paid_in_full" : "balance_due";
    case "completed":
      return "completed";
    default:
      return "cancelled";
  }
}

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: "info" | "warning" | "success" | "danger" | "neutral" }> = {
  initiated: { label: "Pago iniciado", tone: "info" },
  pending: { label: "Pago en proceso", tone: "warning" },
  approved: { label: "Pago registrado", tone: "success" },
  declined: { label: "Pago rechazado", tone: "danger" },
  error: { label: "Error en el pago", tone: "danger" },
  expired: { label: "Sin completar", tone: "neutral" },
};

const METHOD: Record<string, string> = { MANUAL: "Registrado por el equipo" };
export const methodLabel = (m: string) => METHOD[m] ?? m;

export const kindLabel = (k: PaymentKind) => (k === "deposit" ? "Abono" : k === "full" ? "Pago total" : "Saldo");
