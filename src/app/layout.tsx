import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Nunito, Plus_Jakarta_Sans } from "next/font/google";
import localFont from "next/font/local";
import { ServiceWorker } from "@/components/site/service-worker";
import { SiteProvider } from "@/components/site/site-provider";
import { CookieConsent } from "@/components/site/cookie-consent";
import { config } from "@/lib/config";
import { getSiteCabins } from "@/lib/server/cabins";
import { getSiteContent } from "@/lib/server/site";
import { EMPTY_LISTS } from "@/lib/site-content";
import { SHARE_IMAGE, baseUrl, indexable } from "@/lib/server/seo";
import "@/app/globals.css";

// Las letras de Fifí: Lilita One para títulos y nombre (redonda y gruesa, como las letras del letrero) y Nunito para
// el texto (redondeada y fácil de leer).
// Lilita One va en el repositorio (latín, de Google Fonts, licencia OFL): el nombre de la marca no depende de que el
// servidor alcance Google al compilar o al arrancar en desarrollo; si no lo alcanzaba, salía la letra de reserva.
const lilita = localFont({ src: "./fonts/lilita-one-latin.woff2", variable: "--font-lilita", weight: "400", display: "swap" });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"] });
// Plus Jakarta Sans: la letra del sitio público (clase .site-ui en globals.css: portada y páginas de app/(site)), de la familia de las
// letras de los sitios de alojamiento. Es la misma del panel, que la carga por su cuenta (app/admin/layout.tsx).
const landingFont = Plus_Jakarta_Sans({ variable: "--font-landing", subsets: ["latin"] });

// Las páginas se regeneran cada hora o al guardar contenido en el panel (revalidatePath).
export const revalidate = 3600;

export const metadata: Metadata = {
  metadataBase: baseUrl(),
  // El sitio de pruebas (QA) repite el contenido del real: fuera de Google.
  ...(!indexable() && { robots: { index: false, follow: false } }),
  title: { default: config.name, template: `%s | ${config.name}` },
  description: "Cabañas y restaurante de finca a 5 minutos de Murillo, Tolima: baño privado, balcón con vista a la montaña y desayuno incluido.",
  openGraph: { locale: "es_CO", siteName: config.name, type: "website", images: [SHARE_IMAGE] },
  twitter: { card: "summary_large_image", images: [SHARE_IMAGE.url] },
  // PWA: los íconos salen de app/favicon.ico, app/icon.tsx y app/apple-icon.tsx (el logo, lib/app-icon.tsx); el manifiesto, de app/manifest.webmanifest.
  manifest: "/manifest.webmanifest",
  applicationName: config.name,
  appleWebApp: { capable: true, title: "La Vaca Fifí", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  themeColor: "#FFF8EB",
};

// Apariencia del panel antes de pintar (components/admin/appearance.tsx), para que el modo oscuro no destelle en claro.
const ADMIN_THEME = `try{if(location.pathname.startsWith("/admin")){var p=localStorage.getItem("vf-admin-theme");document.documentElement.dataset.adminTheme=p==="dark"||(p==="system"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light"}}catch(e){}`;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [site, cabins] = await Promise.all([getSiteContent(), getSiteCabins()]);
  // Las listas de la portada (galería, menú, lugares…) las pinta el servidor: no viajan otra vez al navegador en cada página.
  const content = { ...site, ...EMPTY_LISTS };
  return (
    <html lang="es" data-scroll-behavior="smooth" className={`${lilita.variable} ${nunito.variable} ${landingFont.variable}`} suppressHydrationWarning>
      <body>
        <Script id="admin-theme" strategy="beforeInteractive">
          {ADMIN_THEME}
        </Script>
        <SiteProvider content={content} cabins={cabins}>
          {children}
          <CookieConsent />
        </SiteProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
