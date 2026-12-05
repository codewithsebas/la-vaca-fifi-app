import { describe, expect, it } from "vitest";
import { MAX_AUTO_CANCEL, decideChannelCancellations, type LinkedReservation } from "@/lib/channel-cancel";

const TODAY = "2026-12-05";
const res = (code: string, over: Partial<LinkedReservation> = {}): LinkedReservation => ({
  code,
  status: "confirmed",
  checkIn: "2026-12-26",
  paid: 0,
  groupCode: null,
  channel: "Booking.com",
  ...over,
});
const gone = (code: string, uid = `uid-${code}`) => ({ externalUid: `${uid}|2026-12-26|2026-12-28`, reservationCode: code });

describe("decideChannelCancellations", () => {
  it("cancela una reserva de Booking futura, sin pagos y suelta", () => {
    expect(decideChannelCancellations([gone("VF-A")], new Set(), [res("VF-A")], TODAY)).toEqual([{ code: "VF-A", cancel: true }]);
  });

  it("también la que no tiene abono o se reprogramó, y la que llega hoy", () => {
    const rs = [res("VF-A", { status: "pending_deposit" }), res("VF-B", { status: "rescheduled", checkIn: TODAY })];
    expect(decideChannelCancellations([gone("VF-A"), gone("VF-B")], new Set(), rs, TODAY).every((d) => d.cancel)).toBe(true);
  });

  it("no cancela si el mismo UID sigue en Booking con otras fechas (es un cambio)", () => {
    expect(decideChannelCancellations([gone("VF-A", "abc@booking.com")], new Set(["abc@booking.com"]), [res("VF-A")], TODAY)).toEqual([
      { code: "VF-A", cancel: false, reason: "modified" },
    ]);
  });

  it("no cancela si Booking trajo fechas nuevas en la misma cabaña (puede ser un cambio)", () => {
    expect(decideChannelCancellations([gone("VF-A")], new Set(), [res("VF-A")], TODAY, true)).toEqual([{ code: "VF-A", cancel: false, reason: "modified" }]);
  });

  it("no cancela si tiene pagos, es de un grupo, ya llegó o no es de Booking", () => {
    const cases: [Partial<LinkedReservation>, string][] = [
      [{ paid: 100_000 }, "paid"],
      [{ groupCode: "VF-G" }, "group"],
      [{ status: "checked_in" }, "status"],
      [{ status: "completed" }, "status"],
      [{ status: "cancelled" }, "status"],
      [{ checkIn: "2026-12-04" }, "started"],
      [{ channel: "Airbnb" }, "not_booking"],
    ];
    for (const [over, reason] of cases)
      expect(decideChannelCancellations([gone("VF-A")], new Set(), [res("VF-A", over)], TODAY)).toEqual([{ code: "VF-A", cancel: false, reason }]);
  });

  it("no cancela una reserva que no encuentra", () => {
    expect(decideChannelCancellations([gone("VF-A")], new Set(), [], TODAY)).toEqual([{ code: "VF-A", cancel: false, reason: "not_found" }]);
  });

  it("si Booking quita muchas de golpe, no cancela ninguna", () => {
    const codes = Array.from({ length: MAX_AUTO_CANCEL + 1 }, (_, i) => `VF-${i}`);
    const out = decideChannelCancellations(
      codes.map((c) => gone(c)),
      new Set(),
      codes.map((c) => res(c)),
      TODAY,
    );
    expect(out.every((d) => !d.cancel && d.reason === "too_many")).toBe(true);
  });

  it("hasta el límite sí las cancela", () => {
    const codes = Array.from({ length: MAX_AUTO_CANCEL }, (_, i) => `VF-${i}`);
    expect(
      decideChannelCancellations(
        codes.map((c) => gone(c)),
        new Set(),
        codes.map((c) => res(c)),
        TODAY,
      ).every((d) => d.cancel),
    ).toBe(true);
  });
});
