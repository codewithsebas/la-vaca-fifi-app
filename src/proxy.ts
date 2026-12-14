import { NextResponse, type NextRequest } from "next/server";
import { config as business } from "@/lib/config";

// Modo «solo panel» (SOLO_PANEL=1): mientras el sitio público no esté contratado, solo se publica el panel.
// Las páginas del sitio redirigen a /admin y su API responde 404. Siguen abiertas las rutas del panel, los despachadores de
// avisos push y de correos, la lectura del buzón y de los calendarios de Booking (los llama la base de datos) y el
// calendario de cada cabaña que importa Booking (/api/ical).
const ABIERTAS = [
  "/admin",
  "/login",
  "/vista-previa", // sin datos propios: solo pinta lo que le envía el panel que la contiene
  "/api/admin",
  "/api/push",
  "/api/email",
  "/api/booking",
  "/api/channels",
  "/api/ical",
  "/icon",
  "/apple-icon",
  "/icons",
  "/correo",
  "/manifest.webmanifest",
];

const abierta = (path: string) => ABIERTAS.some((p) => path === p || path.startsWith(`${p}/`));

// www.lavacafifi.com sirve el mismo sitio: sus páginas públicas pasan de forma permanente a la dirección oficial, para que Google
// vea una sola. El panel y la API no se mueven: la sesión y los datos sin conexión del equipo son de la dirección donde se abrieron.
const OFFICIAL = new URL(business.url);
function officialUrl(req: NextRequest) {
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",")[0].trim().toLowerCase();
  const { pathname, search } = req.nextUrl;
  if (host !== `www.${OFFICIAL.host}` || pathname.startsWith("/api/") || abierta(pathname)) return null;
  return new URL(pathname + search, OFFICIAL);
}

export function proxy(req: NextRequest) {
  const official = officialUrl(req);
  if (official) return NextResponse.redirect(official, 308);
  if (process.env.SOLO_PANEL !== "1") return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (abierta(pathname)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return NextResponse.redirect(new URL("/admin", req.url));
}

// Fuera del proxy: archivos de Next y todo lo que tenga extensión (fotos, logo, sw.js, offline.html…).
export const config = { matcher: ["/((?!_next/|.*\\.[a-zA-Z0-9]+$).*)"] };
