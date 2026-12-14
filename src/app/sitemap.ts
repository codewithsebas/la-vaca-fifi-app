import type { MetadataRoute } from "next";
import { getSiteCabins } from "@/lib/server/cabins";
import { absolute, privacyIsDraft } from "@/lib/server/seo";
import { getSiteContent } from "@/lib/server/site";
import { PAGES, explorePages } from "@/lib/site-pages";

export const revalidate = 3600;

// Las páginas que se muestran en Google (las demás llevan noindex), cada una con sus fotos para Google Imágenes.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [content, cabins] = await Promise.all([getSiteContent(), getSiteCabins()]);
  const { photos, highlights, gallery, menuItems } = content;
  const images: Record<string, (string | null | undefined)[]> = {
    "/": [photos["portada-1"], ...highlights.filter((h) => h.section === "natural").map((h) => h.photo), ...gallery.map((g) => g.photo)],
    [PAGES.cabins.path]: cabins.flatMap((c) => c.photos),
    [PAGES.restaurant.path]: [photos["exp-restaurante"], photos["restaurante-2"]],
    [PAGES.menu.path]: menuItems.map((i) => i.photo),
    [PAGES.murillo.path]: highlights.filter((h) => h.section !== "natural").map((h) => h.photo),
    [PAGES.directions.path]: [photos.contact],
  };
  const paths = ["/", ...explorePages(content).map((p) => p.path), PAGES.booking.path, "/politicas", ...(privacyIsDraft ? [] : ["/privacidad"])];
  return paths.map((path) => {
    const own = [...new Set((images[path] ?? []).filter((p): p is string => !!p))].map(absolute);
    return { url: absolute(path), ...(own.length && { images: own }) };
  });
}
