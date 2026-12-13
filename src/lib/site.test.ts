import { describe, expect, it } from "vitest";
import { wa } from "@/lib/format";
import { arrivalAllowed, arrivalOptions, arrivalOrder, fmtArrival, isCheckInWindow } from "@/lib/site";

describe("llegada hasta la 1:00 a. m.", () => {
  it("la ventana puede terminar en la madrugada siguiente", () => {
    expect(isCheckInWindow("14:00", "01:00")).toBe(true);
    expect(isCheckInWindow("14:00", "22:00")).toBe(true);
    expect(isCheckInWindow("14:00", "14:00")).toBe(false);
    expect(isCheckInWindow("14:00", "10:00")).toBe(false); // no es madrugada: es un error
    expect(isCheckInWindow("14:00", "24:30")).toBe(false);
  });

  it("ofrece cada media hora, pasando por la medianoche, hasta la 1:00", () => {
    const o = arrivalOptions("14:00", "01:00");
    expect(o).toHaveLength(23);
    expect(o[0]).toEqual(["14:00", "2:00 p. m."]);
    expect(o.slice(-4).map(([v]) => v)).toEqual(["23:30", "00:00", "00:30", "01:00"]);
    expect(o.at(-1)![1]).toBe("1:00 a. m. (madrugada)");
  });

  it("una ventana del mismo día sigue igual", () => {
    expect(arrivalOptions("14:00", "16:00").map(([v]) => v)).toEqual(["14:00", "14:30", "15:00", "15:30", "16:00"]);
  });

  it("el servidor acepta la 1:00 y rechaza lo que está por fuera", () => {
    for (const v of ["14:00", "23:45", "00:00", "01:00"]) expect(arrivalAllowed(v, "14:00", "01:00"), v).toBe(true);
    for (const v of ["01:30", "13:30", "99:99", "", "1:00"]) expect(arrivalAllowed(v, "14:00", "01:00"), v).toBe(false);
  });

  it("en la lista del día, la 1:00 a. m. va después de las 11:00 p. m.", () => {
    expect(["01:00", "23:00", "15:00", "00:30"].sort((a, b) => (arrivalOrder(a) < arrivalOrder(b) ? -1 : 1))).toEqual(["15:00", "23:00", "00:30", "01:00"]);
    expect(fmtArrival("01:00")).toBe("1:00 a. m. (madrugada)");
    expect(fmtArrival("20:30")).toBe("8:30 p. m.");
  });
});

describe("enlace de WhatsApp", () => {
  it("agrega el indicativo a un celular de Colombia guardado sin él", () => {
    expect(wa("3142374008")).toBe("https://wa.me/573142374008");
    expect(wa("573142374008", "Hola")).toBe("https://wa.me/573142374008?text=Hola");
  });
});
