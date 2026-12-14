import "server-only";
import type { Metadata } from "next";
import { config, type Cabin } from "@/lib/config";
import { cop } from "@/lib/format";
import { env } from "@/lib/server/env";
import type { SiteConfig, SiteService, SiteTexts } from "@/lib/site";
import { menuOf, type SiteLists } from "@/lib/site-content";
import { PAGES, type SitePage } from "@/lib/site-pages";

// Lo que leen los buscadores y las redes: dirección oficial, imagen al compartir y datos estructurados (schema.org).

// Dirección oficial, sin importar por cuál se entró (con o sin www): evita contenido duplicado.
export const baseUrl = () => new URL(env.siteUrl || config.url);
export const absolute = (path: string) => new URL(path, baseUrl()).toString();

// Solo el sitio real se muestra en Google: ni el de pruebas (QA) ni el modo «solo panel».
export const indexable = () => !env.isQa && !env.soloPanel;

// Imagen al compartir en WhatsApp y redes: 1200 × 630, menos de 300 KB (límite de WhatsApp).
export const SHARE_IMAGE = { url: "/fotos/compartir.jpg", width: 1200, height: 630, alt: "Entrada de La Vaca Fifí en Murillo, Tolima" };
// openGraph de una página reemplaza el del layout completo: estos campos se repiten en todas.
export const SHARE: NonNullable<Metadata["openGraph"]> = { locale: "es_CO", siteName: config.name, type: "website", images: [SHARE_IMAGE] };

// Metadatos de una página con tema propio (lib/site-pages.ts).
export const pageMetadata = ({ path, title, description }: SitePage): Metadata => ({
  title,
  description,
  alternates: { canonical: path },
  openGraph: { ...SHARE, url: path, title: `${title} | ${config.name}`, description },
});

// La política de privacidad sigue con campos entre llaves: fuera de Google hasta completarlos (lib/config.ts).
export const privacyIsDraft = [config.razonSocial, config.nit, config.correoReservas].some((v) => v.startsWith("{"));

type Page = { cabins: Cabin[]; site: SiteConfig; texts: SiteTexts; services: SiteService[]; lists: SiteLists };

const graph = (nodes: object[]) => ({ "@context": "https://schema.org", "@graph": nodes });
// Identificadores del grafo: los mismos en todas las páginas, para que Google sepa que hablan de lo mismo.
const id = (name: string) => `${absolute("/")}#${name}`;

const address = {
  "@type": "PostalAddress",
  streetAddress: config.street,
  addressLocality: config.city,
  addressRegion: config.region,
  addressCountry: config.country,
};
const geo = { "@type": "GeoCoordinates", latitude: config.lat, longitude: config.lng };
const phoneOf = (site: SiteConfig) => "+57 " + site.phones[0];

// Nombre del sitio en Google: sale del nodo WebSite de la portada. Los alternativos, por si no toma el principal.
const websiteNode = () => ({
  "@type": "WebSite",
  "@id": id("sitio"),
  url: absolute("/"),
  name: config.name,
  alternateName: ["La Vaca Fifi", `Cabañas ${config.name}`],
  inLanguage: "es-CO",
  publisher: { "@id": id("alojamiento") },
});

export function restaurantNode({ site, texts, lists }: Pick<Page, "site" | "texts" | "lists">) {
  const menu = menuOf(lists).filter((m) => m.items.length);
  return {
    "@type": "Restaurant",
    "@id": id("restaurante"),
    name: `Restaurante y café ${config.name}`,
    ...(texts.restaurant.description && { description: texts.restaurant.description }),
    url: absolute(PAGES.restaurant.path),
    image: absolute("/fotos/restaurante-techo-colores.jpg"),
    servesCuisine: "Colombiana",
    telephone: phoneOf(site),
    address,
    geo,
    parentOrganization: { "@id": id("alojamiento") },
    ...(menu.length && {
      hasMenu: {
        "@type": "Menu",
        url: absolute(PAGES.menu.path),
        hasMenuSection: menu.map(({ category, items }) => ({
          "@type": "MenuSection",
          name: category.name,
          hasMenuItem: items.map((i) => ({
            "@type": "MenuItem",
            name: i.name,
            ...(i.description && { description: i.description }),
            ...(i.photo && { image: absolute(i.photo) }),
            offers: { "@type": "Offer", price: i.price, priceCurrency: "COP" },
          })),
        })),
      },
    }),
  };
}

export function murilloNode(lists: SiteLists) {
  return {
    "@type": "TouristDestination",
    "@id": id("murillo"),
    name: "Murillo, Tolima",
    url: absolute(PAGES.murillo.path),
    includesAttraction: lists.highlights
      .filter((h) => h.section === "place")
      .map((p) => ({
        "@type": "TouristAttraction",
        name: p.title,
        ...(p.description && { description: p.description }),
        ...(p.photo && { image: absolute(p.photo) }),
      })),
  };
}

// Página interna: qué es, de qué trata y sus migas de pan (las mismas que se ven arriba, components/site/page-parts.tsx).
export function pageLd({ path, label, title, description }: SitePage, about: string, nodes: object[] = []) {
  const url = absolute(path);
  return graph([
    {
      "@type": "WebPage",
      "@id": url,
      url,
      name: title,
      description,
      inLanguage: "es-CO",
      isPartOf: { "@id": id("sitio") },
      about: { "@id": id(about) },
      breadcrumb: { "@id": `${url}#migas` },
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${url}#migas`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Inicio", item: absolute("/") },
        { "@type": "ListItem", position: 2, name: label, item: url },
      ],
    },
    ...nodes,
  ]);
}

// La portada: un solo grafo con lo mismo que se ve en la página (Google exige que coincidan). La calificación no va: es de
// Booking.com y Google no admite como propias las reseñas de otro sitio.
export function homeLd({ cabins, site, texts, services, lists }: Page) {
  const social = Object.values(texts.social).filter(Boolean);
  const photos = [...new Set([...cabins.flatMap((c) => c.photos.slice(0, 1)), ...lists.gallery.map((g) => g.photo)])].slice(0, 8);
  const prices = cabins.map((c) => c.couple);
  return graph([
    websiteNode(),
    {
      "@type": "LodgingBusiness",
      "@id": id("alojamiento"),
      name: config.name,
      description: texts.hero.description || config.tagline,
      url: absolute("/"),
      image: (photos.length ? photos : [SHARE_IMAGE.url]).map(absolute),
      logo: absolute("/logo-la-vaca-fifi.png"),
      telephone: phoneOf(site),
      address,
      geo,
      hasMap: `https://www.google.com/maps/search/?api=1&query=${config.lat},${config.lng}`,
      ...(prices.length && { priceRange: `${cop(Math.min(...prices))} - ${cop(Math.max(...prices))} COP por noche` }),
      currenciesAccepted: "COP",
      checkinTime: site.checkInStart,
      checkoutTime: site.checkOutTime,
      petsAllowed: true,
      amenityFeature: services.filter((s) => !s.note).map((s) => ({ "@type": "LocationFeatureSpecification", name: s.title, value: true })),
      ...(social.length && { sameAs: social }),
      potentialAction: { "@type": "ReserveAction", target: absolute(PAGES.booking.path) },
    },
    restaurantNode({ site, texts, lists }),
    ...(lists.highlights.some((h) => h.section === "place") ? [murilloNode(lists)] : []),
    ...(lists.faqs.length
      ? [
          {
            "@type": "FAQPage",
            "@id": id("preguntas"),
            mainEntity: lists.faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
          },
        ]
      : []),
  ]);
}
