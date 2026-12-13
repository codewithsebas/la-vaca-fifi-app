import type { MetadataRoute } from "next";
import { absolute, indexable } from "@/lib/server/seo";

// Al momento: SOLO_PANEL se lee al arrancar, no al compilar.
export const dynamic = "force-dynamic";

// El sitio de pruebas y el modo «solo panel» no se rastrean. En el real, fuera el panel, la API y las herramientas.
export default function robots(): MetadataRoute.Robots {
  if (!indexable()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/login", "/vista-previa", "/correos"] },
    sitemap: absolute("/sitemap.xml"),
  };
}
