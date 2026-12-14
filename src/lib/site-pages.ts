// Páginas del sitio con tema propio: de aquí salen el menú, el pie, las migas de pan, el mapa del sitio y los títulos de Google.
// Las que dependen de contenido del panel (el menú, los lugares de Murillo) solo existen mientras haya algo publicado.
import type { SiteLists } from "@/lib/site-content";

// label: texto de los enlaces que llevan a la página, corto y siempre el mismo (Google lo usa para los subenlaces).
// title: título en Google, sin el nombre del sitio (lo agrega la plantilla del layout). description: resumen en Google.
export type SitePage = { path: string; label: string; title: string; description: string };

export const PAGES = {
  cabins: {
    path: "/cabanas",
    label: "Cabañas",
    title: "Cabañas en Murillo, Tolima",
    description:
      "Conoce cada cabaña de La Vaca Fifí: fotos, camas, capacidad y precio por noche, con baño privado y desayuno incluido, a 5 minutos de Murillo, Tolima.",
  },
  restaurant: {
    path: "/restaurante",
    label: "Restaurante y café",
    title: "Restaurante y café en Murillo, Tolima",
    description: "Comida casera y café de la casa con vista a la montaña, en la vía Líbano – Murillo. Para los huéspedes y para quienes van de paso.",
  },
  menu: {
    path: "/menu",
    label: "Menú",
    title: "Menú del restaurante",
    description: "Los platos y precios del restaurante de La Vaca Fifí, en la vía Líbano – Murillo, Tolima: comida casera recién hecha.",
  },
  murillo: {
    path: "/que-hacer-en-murillo",
    label: "Qué hacer en Murillo",
    title: "Qué hacer en Murillo, Tolima",
    description:
      "Qué ver y hacer en Murillo, Tolima: el pueblo de casas de colores, la ruta al Nevado del Ruiz, naturaleza y planes de campo, con consejos para tu visita.",
  },
  directions: {
    path: "/como-llegar",
    label: "Cómo llegar",
    title: "Cómo llegar",
    description:
      "La Vaca Fifí queda en la vereda Pajonales, vía Líbano – Murillo, a 5 minutos de Murillo, Tolima. Mapa, dirección y ruta en Google Maps o Waze.",
  },
  booking: {
    path: "/reservar",
    label: "Reservar",
    title: "Reservar cabaña",
    description: "Reserva en línea tu cabaña en La Vaca Fifí, a 5 minutos de Murillo, Tolima: elige fechas, mira la disponibilidad y el precio, y confirma.",
  },
} as const satisfies Record<string, SitePage>;

export type PageKey = keyof typeof PAGES;

// Páginas para conocer la finca que hoy tienen contenido, en el orden del menú. `lists`: solo lo publicado (publicLists).
export function explorePages(lists: Pick<SiteLists, "highlights" | "menuItems">): SitePage[] {
  return [
    PAGES.cabins,
    PAGES.restaurant,
    ...(lists.menuItems.length ? [PAGES.menu] : []),
    ...(lists.highlights.some((h) => h.section !== "natural") ? [PAGES.murillo] : []),
    PAGES.directions,
  ];
}

// Secciones de la portada sin contenido publicado: no salen en el menú.
export const emptySections = (lists: Pick<SiteLists, "gallery" | "faqs">) =>
  [!lists.gallery.length && "finca", !lists.faqs.length && "preguntas"].filter((x) => x !== false);
