import "server-only";
import { cache } from "react";
import { DEFAULT_PHOTOS, defaultContent, mergeSite, mergeTexts, type SiteContent } from "@/lib/site";
import { type HighlightSection, publicLists } from "@/lib/site-content";
import { mergeTheme } from "@/lib/theme";
import { createServiceClient, hasServiceConfig } from "@/lib/supabase/server";
import type { Db } from "@/lib/server/db";
import { env } from "@/lib/server/env";

export const PHOTO_BUCKET = "site-images";

export const photoUrl = (path: string) => `${env.supabaseUrl}/storage/v1/object/public/${PHOTO_BUCKET}/${path}`;

// "https://…/site-images/cabins/x/1.webp" → "cabins/x/1.webp" (solo URLs de este bucket).
export const photoPath = (url: string) => {
  const prefix = photoUrl("");
  return url.startsWith(prefix) ? url.slice(prefix.length) : null;
};

// Foto de un elemento de la portada: del bucket o, si empieza por «/», del repositorio (public/fotos).
const mediaUrl = (path: string) => (path.startsWith("/") ? path : photoUrl(path));

export async function loadSiteContent(sb: Db): Promise<SiteContent> {
  const [
    { data: s },
    { data: policies },
    { data: photos },
    { data: services },
    { data: highlights },
    { data: gallery },
    { data: menuCategories },
    { data: menuItems },
    { data: faqs },
  ] = await Promise.all([
    sb.from("site_settings").select("*").maybeSingle().throwOnError(),
    sb.from("site_policies").select("id, question, answer").order("sort").throwOnError(),
    sb.from("site_photos").select("slot, path").throwOnError(),
    sb.from("site_services").select("id, title, description, icon, note, visible").order("sort").order("created_at").throwOnError(),
    sb.from("site_highlights").select("id, section, title, description, photo, photo_alt, visible").order("sort").order("created_at").throwOnError(),
    sb.from("site_gallery").select("id, path, alt, visible").order("sort").order("created_at").throwOnError(),
    sb.from("site_menu_categories").select("id, name, description, visible").order("sort").order("created_at").throwOnError(),
    sb.from("site_menu_items").select("id, category_id, name, description, price, photo, visible").order("sort").order("created_at").throwOnError(),
    sb.from("site_faqs").select("id, question, answer, visible").order("sort").order("created_at").throwOnError(),
  ]);
  return {
    version: s?.version,
    settings: s
      ? {
          checkInStart: s.check_in_start.slice(0, 5),
          checkInEnd: s.check_in_end.slice(0, 5),
          checkOutTime: s.check_out_time.slice(0, 5),
          depositPct: s.deposit_pct,
          phones: s.phones,
          whatsapp: s.whatsapp,
          rnt: s.rnt,
        }
      : defaultContent.settings,
    policies: policies.map((p) => ({ id: p.id, q: p.question, a: p.answer })),
    photos: Object.fromEntries(photos.map((p) => [p.slot, photoUrl(p.path)])),
    texts: mergeTexts(s?.content),
    // Todos, también los ocultos (el panel los necesita); las páginas públicas muestran solo los visibles.
    services,
    theme: mergeTheme(s?.theme),
    highlights: highlights.map((h) => ({
      id: h.id,
      section: h.section as HighlightSection,
      title: h.title,
      description: h.description,
      photo: h.photo && mediaUrl(h.photo),
      photoAlt: h.photo_alt,
      visible: h.visible,
    })),
    gallery: gallery.map((g) => ({ id: g.id, photo: mediaUrl(g.path), alt: g.alt, visible: g.visible })),
    menuCategories,
    menuItems: menuItems.map(({ category_id, photo, ...i }) => ({ ...i, categoryId: category_id, photo: photo && mediaUrl(photo) })),
    faqs,
  };
}

// Contenido para las páginas públicas (una consulta por render). Si Supabase no responde, valores del diseño. Los huecos
// sin foto subida muestran la del diseño (public/fotos) hasta que se suba una desde el panel; el panel lee
// loadSiteContent, así que ahí siguen apareciendo vacíos.
export const getSiteContent = cache(async (): Promise<SiteContent> => {
  if (!hasServiceConfig()) return defaultContent;
  try {
    const content = await loadSiteContent(createServiceClient());
    // Lo apagado en el panel no sale del servidor.
    return { ...content, ...publicLists(content), photos: { ...DEFAULT_PHOTOS, ...content.photos } };
  } catch (e) {
    console.error("No se pudo leer el contenido del sitio:", e);
    return defaultContent;
  }
});

export async function getSite() {
  const content = await getSiteContent();
  return { ...content, c: mergeSite(content.settings, content.policies, content.texts) };
}

// URL base del sitio para los enlaces que salen de él (correos).
export const siteUrl = (requestOrigin: string) => (env.siteUrl || requestOrigin).replace(/\/$/, "");

// Origen público de una solicitud. Detrás del proxy de Hostinger, req.nextUrl.origin es la dirección interna del servidor
// (https://0.0.0.0:3000): se usa el host que recibió el proxy (X-Forwarded-Host / Host).
export function originOf(req: { headers: Headers; nextUrl: URL }) {
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",")[0].trim();
  if (!host || /^(0\.0\.0\.0|\[::\])(:|$)/.test(host)) return req.nextUrl.origin;
  const proto = (req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "")).split(",")[0].trim() || "https";
  return `${proto}://${host}`;
}
