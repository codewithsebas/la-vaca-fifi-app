import { describe, expect, it } from "vitest";
import {
  addedNights,
  bookingNumberOf,
  cancelledByBooking,
  expandParts,
  goneKind,
  linkFor,
  lostNights,
  ownedByBooking,
  reservationOf,
  subtractNights,
  trimmedFrom,
  uidOf,
  withinStay,
} from "@/lib/channel-links";

const stay = (uid: string, checkIn: string, checkOut: string, code: string | null = "VF-A") => ({
  externalUid: `${uid}|${checkIn}|${checkOut}`,
  checkIn,
  checkOut,
  reservationCode: code,
});

describe("uidOf", () => {
  it("toma el UID de la clave", () => expect(uidOf("abc@booking.com|2026-12-12|2026-12-14")).toBe("abc@booking.com"));
});

describe("linkFor", () => {
  const existing = [stay("abc", "2026-12-11", "2026-12-13"), stay("zzz", "2026-12-20", "2026-12-21", null)];
  const T = "2026-12-12";
  it("conserva el enlace de la misma clave", () =>
    expect(linkFor("abc|2026-12-11|2026-12-13", { uid: "abc", checkIn: "2026-12-11", checkOut: "2026-12-13" }, existing, T)).toBe("VF-A"));
  it("lo pasa a la noche recortada (otro UID, misma salida)", () =>
    expect(linkFor("nuevo|2026-12-12|2026-12-13", { uid: "nuevo", checkIn: "2026-12-12", checkOut: "2026-12-13" }, existing, T)).toBe("VF-A"));
  it("lo pasa a la misma entrada con otra salida (mismo UID)", () =>
    expect(linkFor("abc|2026-12-11|2026-12-15", { uid: "abc", checkIn: "2026-12-11", checkOut: "2026-12-15" }, existing, T)).toBe("VF-A"));
  it("una noche nueva que no continúa ninguna enlazada no queda enlazada", () =>
    expect(linkFor("x|2026-12-13|2026-12-15", { uid: "x", checkIn: "2026-12-13", checkOut: "2026-12-15" }, existing, T)).toBeNull());
  it("recortar noches que aún no llegan no es un recorte", () =>
    expect(linkFor("y|2026-12-12|2026-12-13", { uid: "y", checkIn: "2026-12-12", checkOut: "2026-12-13" }, existing, "2026-12-11")).toBeNull());
  it("una noche sin enlace sigue sin enlace", () =>
    expect(linkFor("zzz|2026-12-20|2026-12-21", { uid: "zzz", checkIn: "2026-12-20", checkOut: "2026-12-21" }, existing, T)).toBeNull());
});

describe("goneKind", () => {
  const TODAY = "2026-12-12";
  const s = stay("abc", "2026-12-11", "2026-12-13");
  it("recorte de las noches pasadas (Booking cambia el UID): nada que avisar", () =>
    expect(goneKind(s, [{ uid: "otro", checkIn: "2026-12-12", checkOut: "2026-12-13" }], TODAY)).toEqual({ kind: "trimmed" }));
  it("mismo UID con otra salida: cambio", () =>
    expect(goneKind(s, [{ uid: "abc", checkIn: "2026-12-11", checkOut: "2026-12-14" }], TODAY)).toEqual({
      kind: "changed",
      checkIn: "2026-12-11",
      checkOut: "2026-12-14",
    }));
  it("si la nueva entrada aún no llega, no es la misma reserva", () =>
    expect(goneKind(stay("abc", "2026-12-20", "2026-12-23"), [{ uid: "otro", checkIn: "2026-12-21", checkOut: "2026-12-23" }], TODAY).kind).toBe("missing"));
  it("sin el UID: Booking ya no la publica", () =>
    expect(goneKind(s, [{ uid: "otro", checkIn: "2026-12-11", checkOut: "2026-12-13" }], TODAY)).toEqual({ kind: "missing" }));
});

describe("trimmedFrom", () => {
  const s = stay("abc", "2026-12-11", "2026-12-13", null);
  it("la noche recortada de una estadía en curso es la misma estadía", () =>
    expect(trimmedFrom({ uid: "otro", checkIn: "2026-12-12", checkOut: "2026-12-13" }, [s], "2026-12-12")).toBe(s));
  it("otra salida no es un recorte", () =>
    expect(trimmedFrom({ uid: "otro", checkIn: "2026-12-12", checkOut: "2026-12-14" }, [s], "2026-12-12")).toBeUndefined());
  it("una entrada que aún no llega no es un recorte", () =>
    expect(trimmedFrom({ uid: "otro", checkIn: "2026-12-12", checkOut: "2026-12-13" }, [s], "2026-12-11")).toBeUndefined());
});

describe("expandParts: estadías que Booking une y el equipo dividió", () => {
  const T = "2026-12-14";
  const part = (from: string, to: string, code: string | null, removedAt: string | null = null) => ({
    externalUid: `abc#${from}|${from}|${to}`,
    checkIn: from,
    checkOut: to,
    reservationCode: code,
    removedAt,
  });
  const ev = (uid: string, checkIn: string, checkOut: string) => ({ uid, checkIn, checkOut });
  const A = part("2026-12-30", "2027-01-01", "VF-A");
  const B = part("2027-01-01", "2027-01-02", null);

  it("sin partes ni reservas enlazadas no cambia nada", () => {
    const plain = { ...A, externalUid: "abc|2026-12-30|2027-01-01", reservationCode: null };
    const events = [ev("abc", "2026-12-30", "2027-01-02")];
    expect(expandParts(events, [plain], T)).toBe(events);
  });
  it("una estadía enlazada conserva sus noches y las que Booking le suma llegan aparte, también antes de la entrada", () => {
    const plain = { ...A, externalUid: "abc|2026-12-30|2027-01-01" };
    const keys = (e: ReturnType<typeof ev>[]) => e.map((x) => `${x.uid}|${x.checkIn}|${x.checkOut}`);
    expect(keys(expandParts([ev("abc", "2026-12-30", "2027-01-02")], [plain], T))).toEqual([plain.externalUid, "abc#2027-01-01|2027-01-01|2027-01-02"]);
    expect(keys(expandParts([ev("xyz", "2026-12-29", "2027-01-01")], [plain], T))).toEqual(["xyz#2026-12-29|2026-12-29|2026-12-30", plain.externalUid]);
  });
  it("una estadía enlazada que Booking acorta no se conserva entera", () =>
    expect(expandParts([ev("abc", "2026-12-30", "2026-12-31")], [{ ...A, externalUid: "abc|2026-12-30|2027-01-01" }], T)).toEqual([
      ev("abc", "2026-12-30", "2026-12-31"),
    ]));
  it("la estadía unida se compara con sus partes, con la misma clave", () => {
    const out = expandParts([ev("abc", "2026-12-30", "2027-01-02"), ev("otro", "2027-01-05", "2027-01-06")], [A, B], T);
    expect(out).toEqual([
      ev("abc#2026-12-30", "2026-12-30", "2027-01-01"),
      ev("abc#2027-01-01", "2027-01-01", "2027-01-02"),
      ev("otro", "2027-01-05", "2027-01-06"),
    ]);
    expect(out.slice(0, 2).map((e) => `${e.uid}|${e.checkIn}|${e.checkOut}`)).toEqual([A.externalUid, B.externalUid]);
  });
  it("si se cancela una de las dos, la otra se conserva y la cancelada deja de venir", () => {
    const out = expandParts([ev("abc", "2026-12-30", "2027-01-01")], [A, B], T);
    expect(out).toEqual([ev("abc#2026-12-30", "2026-12-30", "2027-01-01")]);
    expect(goneKind({ ...B, reservationCode: "VF-B" }, out, T)).toEqual({ kind: "missing" });
  });
  it("si Booking las manda por separado, cada una sigue siendo su parte", () =>
    expect(expandParts([ev("abc", "2026-12-30", "2027-01-01"), ev("xyz", "2027-01-01", "2027-01-02")], [A, B], T).map((e) => e.uid)).toEqual([
      "abc#2026-12-30",
      "abc#2027-01-01",
    ]));
  it("las noches que Booking agrega llegan como una parte nueva", () =>
    expect(expandParts([ev("abc", "2026-12-30", "2027-01-03")], [A, B], T)[2]).toEqual(ev("abc#2027-01-02", "2027-01-02", "2027-01-03")));
  it("con la primera parte en curso, Booking recorta las noches pasadas y las partes no cambian", () =>
    expect(expandParts([ev("nuevo", "2026-12-31", "2027-01-02")], [A, B], "2026-12-31").map((e) => `${e.uid}|${e.checkIn}|${e.checkOut}`)).toEqual([
      A.externalUid,
      B.externalUid,
    ]));
  it("terminada la primera parte, la segunda sigue igual", () =>
    expect(expandParts([ev("nuevo", "2027-01-01", "2027-01-02")], [A, B], "2027-01-01").map((e) => e.uid)).toEqual(["abc#2027-01-01"]));
  it("una parte quitada vuelve solo si conserva su reserva", () => {
    const gone = "2026-12-20T00:00:00Z";
    const e = [ev("abc", "2026-12-30", "2027-01-01")];
    expect(expandParts(e, [{ ...A, removedAt: gone }], T)[0].uid).toBe("abc#2026-12-30");
    expect(expandParts(e, [{ ...A, reservationCode: null, removedAt: gone }], T)).toBe(e);
  });
});

describe("withinStay", () => {
  const s = { checkIn: "2026-12-30", checkOut: "2027-01-02" };
  it("acepta la estadía completa o una parte", () => {
    expect(withinStay(s, "2026-12-30", "2027-01-02")).toBe(true);
    expect(withinStay(s, "2026-12-31", "2027-01-01")).toBe(true);
  });
  it("rechaza noches fuera de la estadía o sin ninguna noche", () => {
    expect(withinStay(s, "2026-12-29", "2027-01-01")).toBe(false);
    expect(withinStay(s, "2026-12-30", "2027-01-03")).toBe(false);
    expect(withinStay(s, "2026-12-31", "2026-12-31")).toBe(false);
  });
});

const nights = (checkIn: string, checkOut: string) => ({ checkIn, checkOut });

describe("noches perdidas y sumadas", () => {
  const T = "2026-12-03";
  it("subtractNights devuelve los huecos", () =>
    expect(
      subtractNights({ from: "2026-12-01", to: "2026-12-10" }, [
        { from: "2026-12-07", to: "2026-12-20" },
        { from: "2026-12-02", to: "2026-12-04" },
      ]),
    ).toEqual([
      { from: "2026-12-01", to: "2026-12-02" },
      { from: "2026-12-04", to: "2026-12-07" },
    ]));
  it("una estadía que Booking quitó del todo se pierde entera", () =>
    expect(lostNights(nights("2026-12-26", "2026-12-27"), [nights("2026-12-28", "2026-12-30")], T)).toEqual([{ from: "2026-12-26", to: "2026-12-27" }]));
  it("si Booking la unió con otra, no se pierde nada", () =>
    expect(lostNights(nights("2026-12-27", "2026-12-28"), [nights("2026-12-27", "2026-12-29")], T)).toEqual([]));
  it("si Booking la acortó, se pierden solo las noches que faltan, y las pasadas no cuentan", () => {
    expect(lostNights(nights("2027-01-05", "2027-01-11"), [nights("2027-01-08", "2027-01-11")], T)).toEqual([{ from: "2027-01-05", to: "2027-01-08" }]);
    expect(lostNights(nights("2026-12-01", "2026-12-04"), [], T)).toEqual([{ from: "2026-12-03", to: "2026-12-04" }]);
  });
  it("addedNights dice qué noches se sumaron por cualquiera de los dos lados", () => {
    expect(addedNights(nights("2026-12-30", "2027-01-02"), [nights("2026-12-30", "2027-01-01")], T)).toEqual([{ from: "2027-01-01", to: "2027-01-02" }]);
    expect(addedNights(nights("2027-01-07", "2027-01-11"), [nights("2027-01-08", "2027-01-11")], T)).toEqual([{ from: "2027-01-07", to: "2027-01-08" }]);
    expect(addedNights(nights("2027-01-07", "2027-01-11"), [], T)).toEqual([]);
    expect(addedNights(nights("2027-01-08", "2027-01-11"), [nights("2027-01-05", "2027-01-11")], T)).toEqual([]);
  });
});

describe("ownedByBooking: lo que el panel no le cierra a Booking", () => {
  const r = { code: "VF-X", ...nights("2026-12-12", "2026-12-14") };
  const s = { ...nights("2026-12-12", "2026-12-14"), reservationCode: null, removedAt: null as string | null };
  it("las enlazadas y las que Booking publica con las mismas fechas", () => {
    expect([...ownedByBooking([{ ...s, reservationCode: "VF-A" }], [])]).toEqual(["VF-A"]);
    expect([...ownedByBooking([s], [r])]).toEqual(["VF-X"]);
  });
  // VF-K23J3: Booking publicó 15 minutos esas fechas en la Cabaña 9 cuando la reserva aún estaba en otra; al moverla, el
  // panel le abrió las noches a Booking.
  it("una estadía sin enlace que Booking ya quitó no es prueba: se sigue cerrando", () =>
    expect(ownedByBooking([{ ...s, removedAt: "2026-12-13T00:00:00Z" }], [r]).size).toBe(0));
  it("sin prueba se siguen cerrando: otras fechas, o ninguna estadía", () => {
    expect(ownedByBooking([{ ...s, checkOut: "2026-12-13" }], [r]).size).toBe(0);
    expect(ownedByBooking([], [r]).size).toBe(0);
  });
  it("reservationOf exige las mismas fechas", () => {
    expect(reservationOf(s, [r])?.code).toBe("VF-X");
    expect(reservationOf(nights("2026-12-12", "2026-12-13"), [r])).toBeUndefined();
  });
});

describe("cancelledByBooking", () => {
  const today = "2026-12-18";
  const res = (code: string, checkIn: string, checkOut: string, unit = 1, externalRef: string | null = null, cabinTypeId = "doble") => ({
    code,
    checkIn,
    checkOut,
    cabinTypeId,
    unit,
    externalRef,
  });
  const st = (checkIn: string, checkOut: string, reservationCode: string | null, removedAt: string | null, unit = 1, cabinTypeId = "doble") => ({
    cabinTypeId,
    unit,
    checkIn,
    checkOut,
    reservationCode,
    removedAt,
  });
  const synced = new Set(["doble|1", "doble|2", "dos-camas|1"]);
  const gone = "2026-12-17T10:00:00Z";

  it("cancela la reserva cuya estadía enlazada Booking quitó", () => {
    expect(cancelledByBooking([res("VF-A", "2026-12-19", "2026-12-21")], [st("2026-12-19", "2026-12-21", "VF-A", gone)], synced, today)).toEqual(["VF-A"]);
  });

  it("no cancela si la reserva sigue enlazada a otra estadía activa (Booking recortó o cambió la salida)", () => {
    const stays = [st("2026-12-19", "2026-12-21", "VF-A", gone), st("2026-12-19", "2026-12-22", "VF-A", null)];
    expect(cancelledByBooking([res("VF-A", "2026-12-19", "2026-12-22")], stays, synced, today)).toEqual([]);
  });

  it("no cancela si una estadía activa de su cabaña cae sobre sus noches (la movieron de cabaña en Booking)", () => {
    const stays = [st("2026-12-19", "2026-12-21", "VF-A", gone), st("2026-12-19", "2026-12-21", null, null)];
    expect(cancelledByBooking([res("VF-A", "2026-12-19", "2026-12-21")], stays, synced, today)).toEqual([]);
  });

  it("no cancela si la cabaña no se leyó bien, si ya llegó o si nunca estuvo enlazada", () => {
    expect(cancelledByBooking([res("VF-A", "2026-12-19", "2026-12-21", 3)], [st("2026-12-19", "2026-12-21", "VF-A", gone, 3)], synced, today)).toEqual([]);
    expect(cancelledByBooking([res("VF-A", "2026-12-17", "2026-12-21")], [st("2026-12-17", "2026-12-21", "VF-A", gone)], synced, today)).toEqual([]);
    expect(cancelledByBooking([res("VF-A", "2026-12-19", "2026-12-21")], [], synced, today)).toEqual([]);
  });

  it("cancela también las otras cabañas de la misma reserva de Booking que Booking ya no publica", () => {
    const rs = [
      res("VF-A", "2026-12-28", "2026-12-29", 2, "5769953545"),
      res("VF-B", "2026-12-28", "2026-12-29", 1, "5769953545-2", "dos-camas"),
      res("VF-C", "2026-12-28", "2026-12-29", 1, "5769953545-3"), // Booking aún ocupa sus noches: sigue
    ];
    const stays = [st("2026-12-28", "2026-12-29", "VF-A", gone, 2), st("2026-12-27", "2026-12-29", null, null)];
    expect(cancelledByBooking(rs, stays, synced, today)).toEqual(["VF-A", "VF-B"]);
  });

  it("lee el número de Booking sin prefijo ni sufijo de cabaña", () => {
    expect(bookingNumberOf("booking:5846705169")).toBe("5846705169");
    expect(bookingNumberOf("6820752520-4")).toBe("6820752520");
    expect(bookingNumberOf("")).toBeNull();
  });
});
