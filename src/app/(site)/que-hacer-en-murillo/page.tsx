import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PhotoLightbox } from "@/components/landing/photo-lightbox";
import { ExperienceGrid, PlaceCard, SectionTitle, StayBanner, placeAnchor } from "@/components/landing/sections";
import { JsonLd } from "@/components/site/json-ld";
import { PageIntro, PageLinks } from "@/components/site/page-parts";
import { murilloNode, pageLd, pageMetadata } from "@/lib/server/seo";
import { getSite } from "@/lib/server/site";
import { PAGES, explorePages } from "@/lib/site-pages";

export const metadata: Metadata = pageMetadata(PAGES.murillo);

// Guía de Murillo con los lugares y experiencias del panel (Contenido del sitio → Murillo y naturaleza).
export default async function MurilloPage() {
  const content = await getSite();
  const places = content.highlights.filter((h) => h.section === "place");
  const experiences = content.highlights.filter((h) => h.section === "experience");
  if (!places.length && !experiences.length) notFound();
  return (
    <main className="flex flex-col gap-10 gutter-1280 pt-6 pb-[72px]">
      <JsonLd data={pageLd(PAGES.murillo, "murillo", [murilloNode(content)])} />
      <PageIntro
        page={PAGES.murillo}
        title={
          <>
            Qué hacer <span className="text-accent">en Murillo, Tolima</span>
          </>
        }
      >
        <p>
          Del pueblo de casas de colores al páramo del Nevado del Ruiz. Estos son los lugares y planes que recomendamos a quienes se hospedan con nosotros.
          Antes de salir, pregúntanos por el estado de la vía y el clima del día.
        </p>
      </PageIntro>
      {places.length > 0 && (
        <section aria-labelledby="lugares-title">
          <SectionTitle id="lugares-title">Lugares para visitar</SectionTitle>
          <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {places.map((h, i) => (
              <li key={h.id} id={placeAnchor(h)} className="scroll-mt-24">
                <PlaceCard h={h} i={i} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {experiences.length > 0 && (
        <section aria-labelledby="experiencias-title">
          <SectionTitle id="experiencias-title">Planes y experiencias</SectionTitle>
          <ExperienceGrid items={experiences} />
        </section>
      )}
      <StayBanner>
        <Link href={PAGES.cabins.path} className="btn btn-card min-h-12 px-5">
          Ver las cabañas
        </Link>
        <Link href={PAGES.booking.path} className="btn btn-cta min-h-12 px-6">
          Consultar fechas
        </Link>
      </StayBanner>
      <PageLinks pages={explorePages(content)} current={PAGES.murillo} />
      <PhotoLightbox photos={[...new Set([...places, ...experiences].flatMap((h) => h.photo ?? []))]} />
    </main>
  );
}
