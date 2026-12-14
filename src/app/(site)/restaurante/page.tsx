import type { Metadata } from "next";
import Link from "next/link";
import { PhotoLightbox } from "@/components/landing/photo-lightbox";
import { JsonLd } from "@/components/site/json-ld";
import { PageIntro, PageLinks } from "@/components/site/page-parts";
import { PhotoSlot } from "@/components/site/photo-slot";
import { CheckIcon, WhatsAppIcon } from "@/components/ui/icons";
import { wa } from "@/lib/format";
import { pageLd, pageMetadata, restaurantNode } from "@/lib/server/seo";
import { getSite } from "@/lib/server/site";
import { lines } from "@/lib/site";
import { PAGES, explorePages } from "@/lib/site-pages";

export const metadata: Metadata = pageMetadata(PAGES.restaurant);

const h2 = "h-pro text-[clamp(1.2rem,2vw,1.4rem)] leading-tight";

export default async function RestaurantPage() {
  const { c, texts, photos, ...content } = await getSite();
  const { restaurant, location } = texts;
  const shots = [photos["exp-restaurante"], photos["restaurante-2"]].filter(Boolean);
  const hasMenu = content.menuItems.length > 0;
  return (
    <main className="flex flex-col gap-10 gutter-1280 pt-6 pb-[72px]">
      <JsonLd data={pageLd(PAGES.restaurant, "restaurante", [restaurantNode({ site: c, texts, lists: content })])} />
      <PageIntro
        page={PAGES.restaurant}
        title={
          <>
            Restaurante y café <span className="text-accent">en Murillo, Tolima</span>
          </>
        }
      >
        {restaurant.description && <p>{restaurant.description}</p>}
      </PageIntro>
      <div className="grid gap-2 sm:grid-cols-2">
        {(["exp-restaurante", "restaurante-2"] as const).map((slot, i) => (
          <div key={slot} className="relative aspect-[4/3] overflow-hidden rounded-ui bg-card-muted">
            <PhotoSlot id={slot} src={photos[slot]} sizes="(min-width: 1360px) 636px, (min-width: 640px) 50vw, 100vw" preload={i === 0} zoom />
          </div>
        ))}
      </div>
      <div className="grid gap-x-16 gap-y-10 md:grid-cols-2">
        <section aria-labelledby="mesa-title">
          <h2 id="mesa-title" className={h2}>
            Lo que encuentras
          </h2>
          <ul className="mt-4 grid gap-3">
            {lines(restaurant.items).map((x) => (
              <li key={x} className="flex items-start gap-3">
                <CheckIcon size={18} className="mt-0.5 text-(--c-green)" />
                {x}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-2.5">
            {hasMenu && (
              <Link href={PAGES.menu.path} className="btn btn-cta min-h-12 px-6">
                Ver el menú
              </Link>
            )}
            <a
              href={wa(c.whatsapp, "Hola, quiero información del restaurante.")}
              target="_blank"
              rel="noopener"
              className="btn btn-card min-h-12 px-6 text-[.95rem]"
            >
              <WhatsAppIcon size={17} />
              Pregunta por el menú del día
            </a>
          </div>
        </section>
        <section aria-labelledby="donde-title">
          <h2 id="donde-title" className={h2}>
            Dónde queda
          </h2>
          <p className="mt-4 font-bold">{c.address}</p>
          {location.note && <p className="mt-2 leading-relaxed text-on-light-muted">{location.note}</p>}
          <Link href={PAGES.directions.path} className="btn btn-card mt-6 min-h-12 px-6 text-[.95rem]">
            Cómo llegar
          </Link>
        </section>
      </div>
      <PageLinks pages={explorePages(content)} current={PAGES.restaurant} />
      <PhotoLightbox photos={shots} />
    </main>
  );
}
