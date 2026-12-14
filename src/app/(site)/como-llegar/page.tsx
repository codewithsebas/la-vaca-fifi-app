import type { Metadata } from "next";
import { LocationDetails } from "@/components/landing/location";
import { PhotoLightbox } from "@/components/landing/photo-lightbox";
import { JsonLd } from "@/components/site/json-ld";
import { PageIntro, PageLinks } from "@/components/site/page-parts";
import { PhoneIcon, WhatsAppIcon } from "@/components/ui/icons";
import { tel, wa } from "@/lib/format";
import { pageLd, pageMetadata } from "@/lib/server/seo";
import { getSite } from "@/lib/server/site";
import { PAGES, explorePages } from "@/lib/site-pages";

export const metadata: Metadata = pageMetadata(PAGES.directions);

export default async function DirectionsPage() {
  const { c, texts, photos, ...content } = await getSite();
  return (
    <main className="flex flex-col gap-10 gutter-1280 pt-6 pb-[72px]">
      <JsonLd data={pageLd(PAGES.directions, "alojamiento")} />
      <PageIntro
        page={PAGES.directions}
        title={
          <>
            Cómo llegar <span className="text-accent">a La Vaca Fifí</span>
          </>
        }
      >
        <p>Estamos en la vereda Pajonales, sobre la vía Líbano – Murillo, a 5 minutos de Murillo, Tolima. Abre la ruta en Google Maps o Waze.</p>
      </PageIntro>
      <div className="-mt-6">
        <LocationDetails photo={photos.contact} note={texts.location.note} />
      </div>
      <section aria-labelledby="llegada-title" className="border-t border-(--line) pt-10">
        <h2 id="llegada-title" className="h-pro text-[1.2rem]">
          El día de tu llegada
        </h2>
        <p className="mt-3 max-w-[68ch] leading-relaxed">
          ¿Te perdiste o quieres saber cómo está la vía? Escríbenos o llámanos. Horario de check-in: {c.checkIn}
        </p>
        <div className="mt-5 flex flex-wrap gap-2.5">
          <a
            href={wa(c.whatsapp, "Hola, voy para La Vaca Fifí y necesito ayuda para llegar.")}
            target="_blank"
            rel="noopener"
            className="btn btn-card min-h-12 px-6"
          >
            <WhatsAppIcon size={17} />
            Escríbenos por WhatsApp
          </a>
          <a href={tel(c.phones[0])} className="btn btn-card min-h-12 px-6 tabular-nums">
            <PhoneIcon size={16} />
            {c.phones[0]}
          </a>
        </div>
      </section>
      <PageLinks pages={explorePages(content)} current={PAGES.directions} />
      {photos.contact && <PhotoLightbox photos={[photos.contact]} />}
    </main>
  );
}
