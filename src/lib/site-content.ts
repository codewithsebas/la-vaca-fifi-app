// Contenido de la portada que se administra por elementos (cada cambio se publica al instante): naturaleza, experiencias y
// lugares de Murillo, galería, menú del restaurante y preguntas frecuentes. Tipos, límites, validación (la misma en el panel
// y en la API) y valores de respaldo. Funciones puras.

export type HighlightSection = "natural" | "experience" | "place";
export const HIGHLIGHT_SECTIONS: HighlightSection[] = ["natural", "experience", "place"];

// photo: URL pública, o null mientras no se suba una (el sitio muestra un paisaje dibujado).
export type SiteHighlight = {
  id: string;
  section: HighlightSection;
  title: string;
  description: string;
  photo: string | null;
  photoAlt: string;
  visible: boolean;
};
export type GalleryPhoto = { id: string; photo: string; alt: string; visible: boolean };
export type MenuCategory = { id: string; name: string; description: string; visible: boolean };
export type MenuItem = { id: string; categoryId: string; name: string; description: string; price: number; photo: string | null; visible: boolean };
export type SiteFaq = { id: string; question: string; answer: string; visible: boolean };

export type SiteLists = {
  highlights: SiteHighlight[];
  gallery: GalleryPhoto[];
  menuCategories: MenuCategory[];
  menuItems: MenuItem[];
  faqs: SiteFaq[];
};
export type ListKind = keyof SiteLists;
export const LIST_KINDS: ListKind[] = ["highlights", "gallery", "menuCategories", "menuItems", "faqs"];
export const isListKind = (v: unknown): v is ListKind => LIST_KINDS.includes(v as ListKind);

// Largo de cada texto y cuántos elementos caben (los aplican el panel, la API y la base de datos).
export const CONTENT_LIMITS = {
  highlights: { title: 70, description: 400, photoAlt: 160, max: 24 }, // max: por sección
  gallery: { alt: 160, max: 80 },
  menuCategories: { name: 50, description: 160, max: 20 },
  menuItems: { name: 80, description: 300, price: 10_000_000, max: 300 },
  faqs: { question: 160, answer: 1200, max: 40 },
} as const;

/* ───────────── Validación ───────────── */

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const line = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
const paragraph = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\n{3,}/g, "\n\n") : "");

type Errors = Record<string, string>;
export type Parsed<K extends ListKind> = { fields: Omit<SiteLists[K][number], "id" | "photo"> } | { errors: Errors };

// Textos limpios y errores por campo. La foto va aparte: se sube como archivo.
export function parseItem<K extends ListKind>(kind: K, raw: unknown): Parsed<K> {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const errors: Errors = {};
  const visible = b.visible !== false;
  const required = (key: string, value: string, max: number, label: string) => {
    if (!value) errors[key] = `Escribe ${label}.`;
    else if (value.length > max) errors[key] = `Máximo ${max} caracteres.`;
  };
  const optional = (key: string, value: string, max: number) => {
    if (value.length > max) errors[key] = `Máximo ${max} caracteres.`;
  };
  let fields: object;
  if (kind === "highlights") {
    const l = CONTENT_LIMITS.highlights;
    const f = { section: b.section as HighlightSection, title: line(b.title), description: paragraph(b.description), photoAlt: line(b.photoAlt), visible };
    if (!HIGHLIGHT_SECTIONS.includes(f.section)) errors.section = "Elige en qué sección va.";
    required("title", f.title, l.title, "el título");
    optional("description", f.description, l.description);
    optional("photoAlt", f.photoAlt, l.photoAlt);
    fields = f;
  } else if (kind === "gallery") {
    const f = { alt: line(b.alt), visible };
    optional("alt", f.alt, CONTENT_LIMITS.gallery.alt);
    fields = f;
  } else if (kind === "menuCategories") {
    const l = CONTENT_LIMITS.menuCategories;
    const f = { name: line(b.name), description: line(b.description), visible };
    required("name", f.name, l.name, "el nombre de la categoría");
    optional("description", f.description, l.description);
    fields = f;
  } else if (kind === "menuItems") {
    const l = CONTENT_LIMITS.menuItems;
    const f = { categoryId: String(b.categoryId ?? ""), name: line(b.name), description: paragraph(b.description), price: Number(b.price), visible };
    if (!UUID_RE.test(f.categoryId)) errors.categoryId = "Elige la categoría.";
    required("name", f.name, l.name, "el nombre del plato");
    optional("description", f.description, l.description);
    if (!Number.isInteger(f.price) || f.price < 1 || f.price > l.price) errors.price = "Escribe el precio en pesos, sin centavos.";
    fields = f;
  } else {
    const l = CONTENT_LIMITS.faqs;
    const f = { question: line(b.question), answer: paragraph(b.answer), visible };
    required("question", f.question, l.question, "la pregunta");
    optional("answer", f.answer, l.answer);
    if (f.visible && !f.answer) errors.answer = "Escribe la respuesta antes de publicarla.";
    fields = f;
  }
  return Object.keys(errors).length ? { errors } : ({ fields } as Parsed<K>);
}

// Nuevo orden de una lista: los ids conocidos y sin repetir, o null si no sirve.
export function cleanOrder(raw: unknown, max = 400): string[] | null {
  if (!Array.isArray(raw)) return null;
  const ids = raw.filter((id): id is string => typeof id === "string" && UUID_RE.test(id));
  return ids.length === raw.length && ids.length > 0 && ids.length <= max && new Set(ids).size === ids.length ? ids : null;
}

/* ───────────── Lo que ve el visitante ───────────── */

// Solo lo publicado. Una pregunta sin respuesta y una categoría sin platos a la vista no se muestran.
export function publicLists(s: SiteLists): SiteLists {
  const categories = s.menuCategories.filter((c) => c.visible);
  const menuItems = s.menuItems.filter((i) => i.visible && categories.some((c) => c.id === i.categoryId));
  return {
    highlights: s.highlights.filter((h) => h.visible),
    gallery: s.gallery.filter((g) => g.visible && g.photo),
    menuCategories: categories.filter((c) => menuItems.some((i) => i.categoryId === c.id)),
    menuItems,
    faqs: s.faqs.filter((f) => f.visible && f.answer.trim()),
  };
}

export const menuOf = (s: Pick<SiteLists, "menuCategories" | "menuItems">) =>
  s.menuCategories.map((category) => ({ category, items: s.menuItems.filter((i) => i.categoryId === category.id) }));

// Contenido guardado antes de existir estas listas (copia del panel sin conexión): vacías.
export const EMPTY_LISTS: SiteLists = { highlights: [], gallery: [], menuCategories: [], menuItems: [], faqs: [] };
export const withLists = <T extends object>(site: T): T & SiteLists => ({ ...EMPTY_LISTS, ...site });

/* ───────────── Valores de respaldo ───────────── */

// Si la base de datos no responde (y en el modo simulado). Los textos iniciales completos viven en la migración
// 20261213000000; aquí solo lo que el negocio ya publica, para que el sitio nunca quede vacío.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const DEFAULT_LISTS: SiteLists = {
  highlights: [
    {
      id: id(1),
      section: "natural",
      title: "Paisajes de montaña",
      description: "Potreros verdes, neblina y cordillera hasta donde alcanza la vista. Aquí el plan puede ser un café caliente en el balcón y nada más.",
      photo: "/fotos/balcon-vista-montanas.jpg",
      photoAlt: "Paisaje de montañas desde el balcón de una cabaña de La Vaca Fifí en Murillo, Tolima",
      visible: true,
    },
    // Con estos dos, la guía /que-hacer-en-murillo no pasa a 404 si la base de datos falla justo al regenerarla.
    {
      id: id(2),
      section: "place",
      title: "Murillo",
      description:
        "El pueblo queda a 5 minutos de las cabañas. Recorre sus calles de casas de colores con balcones, siéntate en el parque y prueba la comida de tierra fría.",
      photo: null,
      photoAlt: "Casas de colores en el pueblo de Murillo, Tolima",
      visible: true,
    },
    {
      id: id(3),
      section: "place",
      title: "Nevado del Ruiz",
      description:
        "La vía que sube desde Murillo lleva al páramo y al volcán nevado más famoso de Colombia, a cerca de una hora en carro de las cabañas. El ingreso depende de la actividad volcánica y del clima: pregunta por el estado de la vía antes de subir.",
      photo: null,
      photoAlt: "Nevado del Ruiz visto desde la vía de Murillo, Tolima",
      visible: true,
    },
  ],
  gallery: [
    ["/fotos/balcon-vista-montanas.jpg", "Balcón con vista a las montañas de Murillo, Tolima"],
    ["/fotos/parque-infantil.jpg", "Parque infantil de La Vaca Fifí"],
    ["/fotos/jardin-flores.jpg", "Jardines y flores de la finca"],
    ["/fotos/escaleras-parque.jpg", "Caminos y zonas verdes de la finca"],
    ["/fotos/cabana-fachada-roja.jpg", "Cabaña de fachada roja de La Vaca Fifí"],
    ["/fotos/cabanas-corredor.jpg", "Corredor de las cabañas de colores"],
  ].map(([photo, alt], i) => ({ id: id(100 + i), photo, alt, visible: true })),
  menuCategories: [],
  menuItems: [],
  faqs: [
    ["¿Hay desayuno?", "Sí. La estadía incluye desayuno americano para los huéspedes."],
    ["¿Hay parqueadero?", "Sí, tenemos parqueadero privado y gratis para los huéspedes."],
    ["¿Se permiten mascotas?", "Sí, tu mascota es bienvenida y no tiene costo adicional. Cuéntanos de ella al reservar."],
    ["¿Qué tan lejos estamos del pueblo?", "Estamos a 5 minutos de Murillo, Tolima, por la vía Líbano – Murillo, en la vereda Pajonales."],
  ].map(([question, answer], i) => ({ id: id(200 + i), question, answer, visible: true })),
};
