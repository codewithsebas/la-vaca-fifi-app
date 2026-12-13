import type { MetadataRoute } from "next";
import { getSiteCabins } from "@/lib/server/cabins";
import { absolute } from "@/lib/server/seo";
import { getSiteContent } from "@/lib/server/site";

export const revalidate = 3600;

// Las páginas que se muestran en Google (las demás llevan noindex), con las fotos de la portada para Google Imágenes.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [content, cabins] = await Promise.all([getSiteContent(), getSiteCabins()]);
  const photos = [...cabins.flatMap((c) => c.photos), ...content.highlights.map((h) => h.photo), ...content.gallery.map((g) => g.photo)];
  const images = [...new Set(photos.filter((p): p is string => !!p))].map(absolute);
  return [
    { url: absolute("/"), changeFrequency: "weekly", priority: 1, images },
    { url: absolute("/politicas"), changeFrequency: "monthly", priority: 0.3 },
    { url: absolute("/privacidad"), changeFrequency: "yearly", priority: 0.1 },
  ];
}
