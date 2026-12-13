import "server-only";
import type { Metadata } from "next";
import { config, type Cabin } from "@/lib/config";
import { cop } from "@/lib/format";
import { env } from "@/lib/server/env";
import type { SiteConfig, SiteService, SiteTexts } from "@/lib/site";
import { menuOf, type SiteLists } from "@/lib/site-content";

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

type Page = { cabins: Cabin[]; site: SiteConfig; texts: SiteTexts; services: SiteService[]; lists: SiteLists };

// Un solo grafo con lo mismo que se ve en la página (Google exige que coincidan). La calificación no va: es de Booking.com y
// Google no admite como propias las reseñas de otro sitio.
export function jsonLd({ cabins, site, texts, services, lists }: Page) {
  const home = absolute("/");
  const lodging = `${home}#alojamiento`;
  const address = {
    "@type": "PostalAddress",
    streetAddress: config.street,
    addressLocality: config.city,
    addressRegion: config.region,
    addressCountry: config.country,
  };
  const geo = { "@type": "GeoCoordinates", latitude: config.lat, longitude: config.lng };
  const telephone = "+57 " + site.phones[0];
  const social = Object.values(texts.social).filter(Boolean);
  const photos = [...new Set([...cabins.flatMap((c) => c.photos.slice(0, 1)), ...lists.gallery.map((g) => g.photo)])].slice(0, 8);
  const prices = cabins.map((c) => c.couple);
  const places = lists.highlights.filter((h) => h.section === "place");
  const menu = menuOf(lists).filter((m) => m.items.length);

  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": `${home}#sitio`, url: home, name: config.name, inLanguage: "es-CO", publisher: { "@id": lodging } },
      {
        "@type": "LodgingBusiness",
        "@id": lodging,
        name: config.name,
        description: texts.hero.description || config.tagline,
        url: home,
        image: (photos.length ? photos : [SHARE_IMAGE.url]).map(absolute),
        logo: absolute("/logo-la-vaca-fifi.png"),
        telephone,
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
        potentialAction: { "@type": "ReserveAction", target: absolute("/reservar") },
      },
      {
        "@type": "Restaurant",
        "@id": `${home}#restaurante`,
        name: `Restaurante y café ${config.name}`,
        ...(texts.restaurant.description && { description: texts.restaurant.description }),
        url: `${home}#restaurante`,
        image: absolute("/fotos/restaurante-techo-colores.jpg"),
        servesCuisine: "Colombiana",
        telephone,
        address,
        geo,
        parentOrganization: { "@id": lodging },
        ...(menu.length && {
          hasMenu: {
            "@type": "Menu",
            url: `${home}#menu`,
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
      },
      ...(places.length
        ? [
            {
              "@type": "TouristDestination",
              "@id": `${home}#murillo`,
              name: "Murillo, Tolima",
              url: `${home}#que-hacer-en-murillo`,
              includesAttraction: places.map((p) => ({
                "@type": "TouristAttraction",
                name: p.title,
                ...(p.description && { description: p.description }),
                ...(p.photo && { image: absolute(p.photo) }),
              })),
            },
          ]
        : []),
      ...(lists.faqs.length
        ? [
            {
              "@type": "FAQPage",
              "@id": `${home}#preguntas`,
              mainEntity: lists.faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
            },
          ]
        : []),
    ],
  };
}
