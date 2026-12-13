// Mapa del panel: cada módulo es una página con su ruta. Lo usan el menú, los títulos y los enlaces.
// Sin "use client": las páginas del servidor también lo leen (validación de segmentos dinámicos).
import type { ComponentType } from "react";
import {
  BanIcon,
  BellIcon,
  BookingIcon,
  CalendarIcon,
  FileTextIcon,
  GridIcon,
  HomeIcon,
  IdCardIcon,
  ListIcon,
  ReceiptIcon,
  RefreshIcon,
  ShieldIcon,
  SlidersIcon,
  SpreadsheetIcon,
  TagIcon,
  TrendIcon,
  UserIcon,
  UsersIcon,
  WalletIcon,
} from "@/components/ui/icons";
import { can, type Permission } from "@/lib/permissions";
import type { PanelRole } from "@/lib/types";

export type ModuleId =
  | "dashboard"
  | "calendario"
  | "notificaciones"
  | "reservas"
  | "booking"
  | "pagos"
  | "clientes"
  | "importar"
  | "cabanas"
  | "bloqueos"
  | "tarifas"
  | "finanzas"
  | "condiciones"
  | "contenido"
  | "empleados"
  | "actividad"
  | "configuracion"
  | "sincronizacion"
  | "perfil";

// `perm`: el permiso que exige (sin él, el módulo no aparece en el menú y su página muestra «sin acceso»).
// `nav: false`: página sin lugar en el menú (se llega desde el encabezado o el menú de la cuenta).
// `off: true`: módulo desactivado por ahora (no aparece en el menú y su página lo indica).
type Module = {
  label: string;
  href: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  group: string;
  description: string;
  perm?: Permission;
  nav?: false;
  off?: true;
};

// El menú va del día a día a la administración: lo de hoy (resumen y calendario); las reservas con lo que se cobra,
// quién las hace y las que llegan de Booking; el alojamiento (cabañas, sus precios y sus cierres); el negocio (cifras y
// condiciones de pago) y, al final, el equipo. Las notificaciones se abren desde la campana del encabezado. El orden de
// este objeto es el del menú.
export const MODULES: Record<ModuleId, Module> = {
  dashboard: {
    label: "Dashboard",
    href: "/admin",
    icon: GridIcon,
    group: "Principal",
    description: "Lo que pasa hoy, lo que falta por cobrar y las próximas llegadas.",
  },
  calendario: { label: "Calendario", href: "/admin/calendario", icon: CalendarIcon, group: "Reservas", description: "Ocupación por cabaña y por día." },
  notificaciones: {
    label: "Notificaciones",
    href: "/admin/notificaciones",
    icon: BellIcon,
    group: "Principal",
    description: "Historial de avisos del panel.",
    nav: false,
  },
  reservas: { label: "Reservas", href: "/admin/reservas", icon: ListIcon, group: "Reservas", description: "Busca, filtra y gestiona cualquier reserva." },
  pagos: {
    label: "Pagos",
    href: "/admin/pagos",
    icon: ReceiptIcon,
    group: "Reservas",
    description: "Pagos recibidos, comprobantes y lo que falta por cobrar.",
  },
  clientes: {
    label: "Clientes",
    href: "/admin/clientes",
    icon: UsersIcon,
    group: "Reservas",
    description: "Historial, valor y valoración interna de cada huésped.",
  },
  booking: {
    label: "Booking",
    href: "/admin/booking",
    icon: BookingIcon,
    group: "Principal",
    description: "Lo que llega de Booking.com: cifras, calendarios iCal de cada cabaña y las reservas por correo de Ayenda por asignar.",
  },
  importar: {
    label: "Importar reservas",
    href: "/admin/importar",
    icon: SpreadsheetIcon,
    group: "Reservas",
    description: "Carga reservas desde un archivo de Excel exportado de otro sistema.",
    perm: "import",
    off: true,
  },
  cabanas: {
    label: "Cabañas",
    href: "/admin/cabanas",
    icon: HomeIcon,
    group: "Alojamiento",
    description: "Cabañas que se ofrecen en el sitio: información, capacidad, fotos y baños.",
    perm: "cabins",
  },
  tarifas: {
    label: "Tarifas",
    href: "/admin/tarifas",
    icon: TagIcon,
    group: "Alojamiento",
    description: "Precio base por cabaña y temporadas con precio especial.",
    perm: "rates",
  },
  bloqueos: {
    label: "Bloqueos y baños",
    href: "/admin/bloqueos",
    icon: BanIcon,
    group: "Alojamiento",
    description: "Fechas cerradas de las cabañas, baños y su estado.",
  },
  finanzas: {
    label: "Finanzas",
    href: "/admin/finanzas",
    icon: TrendIcon,
    group: "Negocio",
    description: "Ingresos, ocupación y su evolución por periodo.",
    perm: "finance",
  },
  condiciones: {
    label: "Condiciones de pago",
    href: "/admin/condiciones",
    icon: WalletIcon,
    group: "Negocio",
    description: "El abono para confirmar las reservas y los datos de pago que ve el huésped.",
    perm: "rates",
  },
  contenido: {
    label: "Contenido del sitio",
    href: "/admin/contenido/portada",
    icon: FileTextIcon,
    group: "Negocio",
    description: "Textos, fotos y datos que ven los huéspedes en el sitio web.",
    perm: "content",
  },
  empleados: {
    label: "Empleados",
    href: "/admin/empleados",
    icon: IdCardIcon,
    group: "Administración",
    description: "Cuentas del equipo, su rol y su acceso al panel.",
    perm: "employees",
  },
  actividad: {
    label: "Actividad",
    href: "/admin/actividad",
    icon: ShieldIcon,
    group: "Administración",
    description: "Quién hizo qué y cuándo en el panel, e inicios de sesión del equipo.",
    perm: "activity",
  },
  configuracion: {
    label: "Configuración",
    href: "/admin/configuracion",
    icon: SlidersIcon,
    group: "Administración",
    description: "Apariencia, sonido, tiempo real y preferencias de este navegador.",
  },
  sincronizacion: {
    label: "Sincronización",
    href: "/admin/sincronizacion",
    icon: RefreshIcon,
    group: "Administración",
    description: "Lo que está guardado en este dispositivo y lo que hay que revisar.",
    nav: false,
  },
  perfil: {
    label: "Mi perfil",
    href: "/admin/perfil",
    icon: UserIcon,
    group: "Cuenta",
    description: "Tu nombre, tu contraseña y lo que puede hacer tu rol.",
    nav: false,
  },
};

export const MODULE_IDS = Object.keys(MODULES) as ModuleId[];
export const NAV_GROUPS = [...new Set(MODULE_IDS.filter((id) => MODULES[id].nav !== false).map((id) => MODULES[id].group))];

// Si el rol puede abrir el módulo (los desactivados no los abre nadie).
export const canOpen = (role: PanelRole | null | undefined, id: ModuleId) => !MODULES[id].off && (!MODULES[id].perm || can(role, MODULES[id].perm));

// Módulo al que pertenece una ruta del panel ("/admin/reservas/VF-1" → "reservas").
export function moduleOf(pathname: string): ModuleId | null {
  const seg = pathname.replace(/^\/admin\/?/, "").split("/")[0];
  if (!seg) return "dashboard";
  return seg !== "dashboard" && (MODULE_IDS as string[]).includes(seg) ? (seg as ModuleId) : null;
}

/* ───────────── Contenido del sitio: una ruta por zona ───────────── */

export type ContentSectionId =
  "portada" | "restaurante" | "menu" | "galeria" | "murillo" | "servicios" | "preguntas" | "horarios" | "politicas" | "contacto" | "redes" | "colores";

// Las zonas van agrupadas por lo que son, y así se muestran en las pestañas: lo que se ve en la página de inicio, lo que
// el huésped necesita saber para reservar y quedarse, los datos del negocio y la apariencia.
export const CONTENT_GROUPS = ["Página de inicio", "Reservas y estadía", "Datos del negocio", "Apariencia"] as const;

export const CONTENT_SECTIONS: { id: ContentSectionId; label: string; group: (typeof CONTENT_GROUPS)[number]; where: string; href: string }[] = [
  {
    id: "portada",
    label: "Portada",
    group: "Página de inicio",
    where: "Lo primero que ven los visitantes: título, frases que rotan, calificación, mosaico de fotos y lo que incluye la estadía.",
    href: "/#top",
  },
  { id: "restaurante", label: "Restaurante", group: "Página de inicio", where: "Sección «Restaurante y café»: textos, lista y fotos.", href: "/#restaurante" },
  { id: "menu", label: "Menú", group: "Página de inicio", where: "Menú del restaurante: categorías y platos con foto, descripción y precio.", href: "/#menu" },
  { id: "galeria", label: "Galería", group: "Página de inicio", where: "Carrusel de fotos «Aquí se descansa en familia».", href: "/#finca" },
  {
    id: "murillo",
    label: "Murillo y naturaleza",
    group: "Página de inicio",
    where: "Los atractivos naturales, las experiencias y los lugares para visitar en Murillo.",
    href: "/#que-hacer-en-murillo",
  },
  { id: "servicios", label: "Servicios", group: "Página de inicio", where: "Sección «Lo que ofrecemos» de la página de inicio.", href: "/#servicios" },
  {
    id: "horarios",
    label: "Horarios",
    group: "Reservas y estadía",
    where: "Sección «Antes de venir» (horarios), el pie de página y las horas de llegada del formulario de reserva.",
    href: "/#antes-de-venir",
  },
  {
    id: "politicas",
    label: "Políticas",
    group: "Reservas y estadía",
    where: "Sección «Reservas y políticas», la página de políticas y el resumen antes de enviar una reserva.",
    href: "/politicas",
  },
  {
    id: "preguntas",
    label: "Preguntas frecuentes",
    group: "Reservas y estadía",
    where: "Las preguntas y respuestas que se despliegan en la página de inicio. Google también las lee.",
    href: "/#preguntas",
  },
  {
    id: "contacto",
    label: "Contacto y ubicación",
    group: "Datos del negocio",
    where: "Botones de WhatsApp, teléfonos del pie de página y secciones «Ubicación» y «Contacto».",
    href: "/#contacto",
  },
  { id: "redes", label: "Redes y datos legales", group: "Datos del negocio", where: "Pie de página: redes sociales y número de RNT.", href: "/#contacto" },
  {
    id: "colores",
    label: "Colores",
    group: "Apariencia",
    where:
      "Fondos, tarjetas, tinta, acentos y botones de todo el sitio. Sin cambios, el sitio usa la paleta original de Fifí. El panel tiene sus propios colores.",
    href: "/",
  },
];

export const isContentSection = (s: string): s is ContentSectionId => CONTENT_SECTIONS.some((x) => x.id === s);

/* ───────────── Rutas ───────────── */

// Clave de cliente ("CC:12345678") ↔ segmento legible de la URL ("cc-12345678").
const DOC_SLUG: Record<string, string> = { CC: "cc", CE: "ce", Pasaporte: "pasaporte", PPT: "ppt", SD: "sd" };

function clientSlug(key: string) {
  const i = key.indexOf(":");
  return `${DOC_SLUG[key.slice(0, i)] ?? key.slice(0, i).toLowerCase()}-${key.slice(i + 1)}`;
}

export function clientKeyOf(slug: string) {
  const i = slug.indexOf("-");
  const type = Object.keys(DOC_SLUG).find((k) => DOC_SLUG[k] === slug.slice(0, i).toLowerCase());
  return type && i > 0 ? `${type}:${slug.slice(i + 1).toUpperCase()}` : null;
}

type Query = Record<string, string | number | null | undefined>;

const withQuery = (path: string, q?: Query) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q ?? {})) if (v !== null && v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `${path}?${s}` : path;
};

export const paths = {
  dashboard: "/admin",
  calendario: (q?: Query) => withQuery("/admin/calendario", q),
  reservas: (q?: Query) => withQuery("/admin/reservas", q),
  reserva: (code: string) => `/admin/reservas/${encodeURIComponent(code)}`,
  booking: "/admin/booking",
  pagos: (q?: Query) => withQuery("/admin/pagos", q),
  clientes: (q?: Query) => withQuery("/admin/clientes", q),
  cliente: (key: string) => `/admin/clientes/${clientSlug(key)}`,
  bloqueos: (q?: Query) => withQuery("/admin/bloqueos", q),
  finanzas: (q?: Query) => withQuery("/admin/finanzas", q),
  condiciones: "/admin/condiciones",
  cabanas: "/admin/cabanas",
  nuevaCabana: "/admin/cabanas/nueva",
  cabana: (id: string) => `/admin/cabanas/${encodeURIComponent(id)}`,
  tarifas: (q?: Query) => withQuery("/admin/tarifas", q),
  contenido: (section?: ContentSectionId) => (section ? `/admin/contenido/${section}` : "/admin/contenido"),
  notificaciones: (q?: Query) => withQuery("/admin/notificaciones", q),
  configuracion: "/admin/configuracion",
  sincronizacion: "/admin/sincronizacion",
  importar: "/admin/importar",
  empleados: "/admin/empleados",
  actividad: (q?: Query) => withQuery("/admin/actividad", q),
  perfil: "/admin/perfil",
};

// Enlaces del panel anterior (/admin?s=reservas&r=CODIGO) → rutas actuales.
export function legacyPath(search: URLSearchParams): string | null {
  const r = search.get("r");
  if (r) return paths.reserva(r);
  const s = search.get("s");
  const id = search.get("id");
  if (!s) return null;
  if (s === "resumen") return paths.dashboard;
  if (s === "clientes" && id) return paths.cliente(id);
  if (s === "cabanas" && id) return id === "nueva" ? paths.nuevaCabana : paths.cabana(id);
  if (s === "contenido" && id && isContentSection(id)) return paths.contenido(id);
  return (MODULE_IDS as string[]).includes(s) ? MODULES[s as ModuleId].href : null;
}
