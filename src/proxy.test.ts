import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

const go = (path: string, headers: Record<string, string>) => proxy(new NextRequest(`https://0.0.0.0:3000${path}`, { headers })).headers.get("location");

describe("dirección oficial", () => {
  it("las páginas públicas de www pasan a la dirección sin www, con sus parámetros", () => {
    expect(go("/", { host: "www.lavacafifi.com" })).toBe("https://lavacafifi.com/");
    expect(go("/reservar?type=doble", { host: "0.0.0.0:3000", "x-forwarded-host": "www.lavacafifi.com" })).toBe("https://lavacafifi.com/reservar?type=doble");
  });

  it("el panel y la API no se mueven de donde se abrieron", () => {
    for (const path of ["/admin", "/admin/reservas", "/login", "/api/availability", "/api/admin/site"])
      expect(go(path, { host: "www.lavacafifi.com" })).toBeNull();
  });

  it("la dirección oficial, QA y el desarrollo local siguen igual", () => {
    for (const host of ["lavacafifi.com", "qa.lavacafifi.com", "localhost:3000"]) expect(go("/cabanas", { host })).toBeNull();
  });
});
