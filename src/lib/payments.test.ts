import { describe, expect, it } from "vitest";
import { paymentsOf } from "@/lib/admin-metrics";
import { OPS } from "@/lib/offline/ops";
import { manualPaymentNote, moneyOf, paidByMethod, payMethodOf, payNoteOf } from "@/lib/payments";
import type { AdminData, PaymentRecord, Reservation } from "@/lib/types";

describe("medio de cada pago", () => {
  it("usa el guardado y, en los anteriores, el del detalle", () => {
    expect(payMethodOf({ method: "cash", detail: "Efectivo" })).toBe("cash");
    expect(payMethodOf({ method: "", detail: "Transferencia · Bancolombia, ref. 4521" })).toBe("transfer");
    expect(payMethodOf({ method: "", detail: "Efectivo (pago del grupo VF-42C8M)" })).toBe("cash");
    expect(payMethodOf({ method: "", detail: "Registrado por el equipo" })).toBeNull();
    expect(payMethodOf({ method: "CARD", detail: "" })).toBeNull();
  });

  it("la nota no repite el medio", () => {
    expect(payNoteOf({ method: "transfer", detail: manualPaymentNote("transfer", "ref. 4521") })).toBe("ref. 4521");
    expect(payNoteOf({ method: "cash", detail: "Efectivo" })).toBe("");
    expect(payNoteOf({ method: "", detail: "Registrado por el equipo" })).toBe("");
    expect(payNoteOf({ method: "transfer", detail: "Comprobante de pago aprobado" })).toBe("Comprobante de pago aprobado");
  });
});

// El ejemplo del negocio: $300.000 en total, $100.000 por transferencia y después $200.000 en efectivo.
describe("pago mixto", () => {
  const quote = { total: 300000, deposit: 150000, balance: 150000 } as Reservation["quote"];
  const start = {
    reservations: [{ code: "VF-MIXTA", status: "confirmed", quote, paid: 0, depositPaidAt: null, balancePaidAt: null }],
    payments: [],
  } as unknown as AdminData;
  const pay = (d: AdminData, opId: string, occurredAt: string, p: object) =>
    OPS["reservation.action"].apply(d, { code: "VF-MIXTA", action: "balance", ...p }, { opId, occurredAt });

  const one = pay(start, "op-1", "2026-12-13T10:00:00Z", { amount: 100000, method: "transfer", note: "ref. 1" });
  const two = pay(one, "op-2", "2026-12-13T20:00:00Z", { amount: 200000, method: "cash" });
  const saved = (d: AdminData) => d.reservations[0];

  it("el primero deja el saldo que falta", () => {
    expect(moneyOf(saved(one))).toMatchObject({ paid: 100000, due: 200000 });
    expect(saved(one).balancePaidAt).toBeNull();
  });

  it("el segundo se suma sin tocar el primero y salda la reserva", () => {
    expect(moneyOf(saved(two))).toMatchObject({ paid: 300000, due: 0 });
    expect(saved(two).balancePaidAt).toBe("2026-12-13T20:00:00Z");
    expect(two.payments).toHaveLength(2);
    const first = (d: AdminData) => d.payments.find((p: PaymentRecord) => p.id === "op-1");
    expect(first(two)).toEqual(first(one));
    expect(two.payments.map((p) => [p.method, p.amount]).sort()).toEqual([
      ["cash", 200000],
      ["transfer", 100000],
    ]);
  });

  it("repetir la misma operación no lo cobra dos veces", () => {
    expect(pay(two, "op-2", "2026-12-13T20:00:00Z", { amount: 200000, method: "cash" })).toEqual(two);
  });

  it("los reportes separan cada pago con su medio", () => {
    expect(paidByMethod(two.payments)).toEqual([
      { method: "cash", label: "Efectivo", amount: 200000 },
      { method: "transfer", label: "Transferencia", amount: 100000 },
    ]);
    const rows = paymentsOf(saved(two), two.payments);
    expect(new Set(rows.map((r) => r.id)).size).toBe(2);
    expect(rows.map((r) => r.method).sort()).toEqual(["cash", "transfer"]);
  });
});
