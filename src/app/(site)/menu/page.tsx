import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PhotoLightbox } from "@/components/landing/photo-lightbox";
import { MenuDishes } from "@/components/landing/sections";
import { JsonLd } from "@/components/site/json-ld";
import { PageIntro, PageLinks } from "@/components/site/page-parts";
import { pageLd, pageMetadata, restaurantNode } from "@/lib/server/seo";
import { getSite } from "@/lib/server/site";
import { PAGES, explorePages } from "@/lib/site-pages";

export const metadata: Metadata = pageMetadata(PAGES.menu);

// Sin platos publicados la página no existe (404) ni se enlaza; aparece sola al cargarlos en el panel.
export default async function MenuPage() {
  const { c, texts, ...content } = await getSite();
  if (!content.menuItems.length) notFound();
  return (
    <main className="flex flex-col gap-10 gutter-1280 pt-6 pb-[72px]">
      <JsonLd data={pageLd(PAGES.menu, "restaurante", [restaurantNode({ site: c, texts, lists: content })])} />
      <PageIntro
        page={PAGES.menu}
        title={
          <>
            Menú <span className="text-accent">del restaurante</span>
          </>
        }
      >
        <p>Comida casera recién hecha, para huéspedes y para quienes pasan por la vía a Murillo.</p>
      </PageIntro>
      <div>
        <MenuDishes categories={content.menuCategories} items={content.menuItems} whatsapp={c.whatsapp} page />
      </div>
      <PageLinks pages={explorePages(content)} current={PAGES.menu} />
      <PhotoLightbox photos={[...new Set(content.menuItems.flatMap((i) => i.photo ?? []))]} />
    </main>
  );
}
