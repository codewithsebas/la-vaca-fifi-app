import { describe, expect, it } from "vitest";
import { channelStayIdOf } from "@/lib/booking";
import { nightState, occupancyOf, withoutReservedNights } from "@/lib/occupancy";
import type { ReservationStatus } from "@/lib/types";

const U = { cabinTypeId: "doble", unit: 1 };
const res = (checkIn: string, checkOut: string, status: ReservationStatus = "confirmed") => ({ ...U, status, checkIn, checkOut });
const src = (over: Partial<Parameters<typeof nightState>[0]> = {}) => ({ reservations: [], blocks: [], channelStays: [], ...over });

describe("nightState: noches de una reserva", () => {
  const s = src({ reservations: [res("2026-12-11", "2026-12-13")] });
  it("ocupa la noche de llegada", () => expect(nightState(s, U, "2026-12-11")).toBe("reservation"));
  it("ocupa la noche siguiente", () => expect(nightState(s, U, "2026-12-12")).toBe("reservation"));
  it("no ocupa la noche de salida", () => expect(nightState(s, U, "2026-12-13")).toBe("free"));
  it("no ocupa la noche anterior", () => expect(nightState(s, U, "2026-12-10")).toBe("free"));
  it("otra cabaña no la ve", () => expect(nightState(s, { cabinTypeId: "doble", unit: 2 }, "2026-12-11")).toBe("free"));
});

describe("nightState: casos límite", () => {
  it("una sola noche", () => {
    const s = src({ reservations: [res("2026-12-31", "2027-01-01")] });
    expect([nightState(s, U, "2026-12-31"), nightState(s, U, "2027-01-01")]).toEqual(["reservation", "free"]);
  });
  it("cambio de año y de mes", () => {
    const s = src({ reservations: [res("2026-12-30", "2027-01-02")] });
    expect(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"].map((d) => nightState(s, U, d))).toEqual([
      "reservation",
      "reservation",
      "reservation",
      "free",
    ]);
  });
  it("fin de febrero en año bisiesto", () => {
    const s = src({ reservations: [res("2028-02-28", "2028-03-01")] });
    expect(["2028-02-28", "2028-02-29", "2028-03-01"].map((d) => nightState(s, U, d))).toEqual(["reservation", "reservation", "free"]);
  });
  it("reservas seguidas: el día de cambio es la noche de la que llega", () => {
    const s = src({ reservations: [res("2026-12-11", "2026-12-13"), res("2026-12-13", "2026-12-14")] });
    expect(nightState(s, U, "2026-12-13")).toBe("reservation");
  });
  it("canceladas y vencidas no ocupan; pendientes de abono tampoco; finalizadas sí", () => {
    const states: ReservationStatus[] = ["cancelled", "expired", "pending_deposit", "completed"];
    expect(states.map((st) => nightState(src({ reservations: [res("2026-12-11", "2026-12-12", st)] }), U, "2026-12-11"))).toEqual([
      "free",
      "free",
      "free",
      "reservation",
    ]);
  });
  it("un bloqueo incluye su último día", () => {
    const s = src({ blocks: [{ ...U, from: "2026-12-11", to: "2026-12-12" }] });
    expect(["2026-12-11", "2026-12-12", "2026-12-13"].map((d) => nightState(s, U, d))).toEqual(["block", "block", "free"]);
  });
});

describe("nightState: noches de Booking", () => {
  const stay = { ...U, checkIn: "2026-12-11", checkOut: "2026-12-13", echo: false, removedAt: null as string | null, reservationCode: null as string | null };
  it("ocupa como una reserva", () => expect(nightState(src({ channelStays: [stay] }), U, "2026-12-12")).toBe("booking"));
  it("quitada después de cumplirse sigue contando (Booking quita las pasadas)", () =>
    expect(nightState(src({ channelStays: [{ ...stay, removedAt: "2026-12-13T05:00:00Z" }] }), U, "2026-12-12")).toBe("booking"));
  it("quitada antes de la noche fue una cancelación", () =>
    expect(nightState(src({ channelStays: [{ ...stay, removedAt: "2026-12-10T15:00:00Z" }] }), U, "2026-12-11")).toBe("free"));
  it("quitada a las 8 p. m. de Colombia: cuenta la fecha de Colombia, no la de UTC", () =>
    // 2026-12-12T01:00Z es el 11 de diciembre a las 8 p. m. en Colombia: la noche del 11 aún no había pasado.
    expect(nightState(src({ channelStays: [{ ...stay, removedAt: "2026-12-12T01:00:00Z" }] }), U, "2026-12-11")).toBe("free"));
  it("las enlazadas y los ecos no se cuentan dos veces", () => {
    expect(nightState(src({ channelStays: [{ ...stay, reservationCode: "VF-A" }] }), U, "2026-12-11")).toBe("free");
    expect(nightState(src({ channelStays: [{ ...stay, echo: true }] }), U, "2026-12-11")).toBe("free");
  });
});

describe("occupancyOf", () => {
  it("los bloqueos salen de la capacidad; Booking y reservas son ocupación", () => {
    const U2 = { cabinTypeId: "doble", unit: 2 };
    const U3 = { cabinTypeId: "doble", unit: 3 };
    const s = src({
      reservations: [res("2026-12-11", "2026-12-12")],
      blocks: [{ ...U2, from: "2026-12-11", to: "2026-12-11" }],
      channelStays: [{ ...U3, checkIn: "2026-12-11", checkOut: "2026-12-12", echo: false, removedAt: null, reservationCode: null }],
    });
    expect(occupancyOf(s, [U, U2, U3], ["2026-12-11"])).toEqual({ busy: 2, blocked: 1, capacity: 2, free: 0, pc: 100 });
  });
});

describe("withoutReservedNights: Booking no se dibuja encima de una reserva", () => {
  const bk = (from: string, to: string) => ({ id: "booking:s1", ...U, from, to });
  it("recorta la noche que ya tiene reserva (Booking aún no lee el panel)", () => {
    expect(withoutReservedNights([bk("2026-12-27", "2026-12-28")], [res("2026-12-26", "2026-12-28")])).toEqual([bk("2026-12-28", "2026-12-28")]);
  });
  it("parte en dos tramos con su propia clave", () => {
    const out = withoutReservedNights([bk("2026-12-30", "2027-01-02")], [res("2026-12-31", "2027-01-01")]);
    expect(out.map((b) => [b.id, b.from, b.to])).toEqual([
      ["booking:s1", "2026-12-30", "2026-12-30"],
      ["booking:s1#1", "2027-01-01", "2027-01-02"],
    ]);
    expect(out.map(channelStayIdOf)).toEqual(["s1", "s1"]);
  });
  it("desaparece si la reserva cubre todas sus noches", () => {
    expect(withoutReservedNights([bk("2026-12-27", "2026-12-27")], [res("2026-12-27", "2026-12-28")])).toEqual([]);
  });
  it("no toca otras cabañas, canceladas ni bloqueos del panel", () => {
    const other = { ...res("2026-12-27", "2026-12-29"), unit: 2 };
    const cancelled = res("2026-12-27", "2026-12-29", "cancelled");
    const panelBlock = { id: "b1", ...U, from: "2026-12-27", to: "2026-12-28" };
    expect(withoutReservedNights([bk("2026-12-27", "2026-12-28"), panelBlock], [other, cancelled, res("2026-12-27", "2026-12-29")])).toEqual([panelBlock]);
  });
});
