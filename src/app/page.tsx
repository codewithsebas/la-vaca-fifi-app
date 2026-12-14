import type { Metadata } from "next";
import { LandingView } from "@/components/landing/landing-view";
import { JsonLd } from "@/components/site/json-ld";
import { SiteTheme, siteViewport } from "@/components/site/site-theme";
import { config } from "@/lib/config";
import { getSiteCabins } from "@/lib/server/cabins";
import { getSite } from "@/lib/server/site";
import { SHARE, homeLd } from "@/lib/server/seo";
import { publicLists } from "@/lib/site-content";

// Termina en el nombre del sitio tal cual, como las demás páginas: Google también lo mira para elegir el nombre que muestra.
const title = `Hospedaje en Murillo, Tolima | ${config.name}`;
const description =
  "Cabañas con vista a las montañas, desayuno incluido y restaurante a 5 minutos de Murillo, Tolima. Conoce el Nevado del Ruiz y qué hacer en Murillo. Reserva en línea.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: { ...SHARE, url: "/", title, description },
};

// Página estática que se regenera cada hora o al guardar tarifas en el panel.
export const revalidate = 3600;

export function generateViewport() {
  return siteViewport();
}

export default async function HomePage() {
  const [cabins, { c: site, photos, texts, services: all, ...content }] = await Promise.all([getSiteCabins(), getSite()]);
  const lists = publicLists(content);
  const services = all.filter((s) => s.visible);
  return (
    <>
      <JsonLd data={homeLd({ cabins, site, texts, services, lists })} />
      <SiteTheme />
      <LandingView cabins={cabins} site={site} photos={photos} texts={texts} services={services} lists={lists} />
    </>
  );
}
