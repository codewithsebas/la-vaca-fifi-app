import { describe, expect, it } from "vitest";
import { awaitingDeposit, paymentState, pendingOf } from "@/lib/admin-metrics";
import type { Reservation } from "@/lib/types";

const quote = {
  base: 160000,
  extraGuests: 0,
  extraAmount: 0,
  total: 160000,
  deposit: 80000,
  balance: 80000,
  pricePerNight: 160000,
  extraPerNight: 0,
  nights: 1,
};
const res = (over: Partial<Reservation>) =>
  ({ status: "confirmed", quote, paid: 0, depositPaidAt: null, balancePaidAt: null, source: "web", ...over }) as Reservation;

describe("reserva confirmada sin pagos", () => {
  it("espera el abono y se cobra el abono", () => {
    const r = res({});
    expect(awaitingDeposit(r)).toBe(true);
    expect(paymentState(r).label).toBe("Confirmada sin abono");
    expect(pendingOf(r)).toEqual({ deposit: 80000, balance: 80000, total: 160000 });
  });

  it("con el abono pagado ya no lo espera", () => {
    const r = res({ paid: 80000, depositPaidAt: "2026-12-12T10:00:00Z" });
    expect(awaitingDeposit(r)).toBe(false);
    expect(paymentState(r).label).toBe("Abono recibido");
  });

  it("una importada se pagó por otro canal", () => {
    expect(awaitingDeposit(res({ source: "import" }))).toBe(false);
  });

  it("una pendiente de abono sigue como antes", () => {
    const r = res({ status: "pending_deposit" });
    expect(awaitingDeposit(r)).toBe(false);
    expect(paymentState(r).label).toBe("Esperando el abono");
  });
});
