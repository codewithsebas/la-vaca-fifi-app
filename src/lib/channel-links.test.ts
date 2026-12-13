import { describe, expect, it } from "vitest";
import { goneKind, linkFor, trimmedFrom, uidOf } from "@/lib/channel-links";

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
