import Link from "next/link";
import { config } from "@/lib/config";
import { wa } from "@/lib/format";
import { emptySections, explorePages } from "@/lib/site-pages";
import { getSite } from "@/lib/server/site";
import { Brand } from "@/components/brand/logo";
import { SiteMenu } from "@/components/site/site-menu";
import { WhatsAppIcon } from "@/components/ui/icons";

const link = "inline-flex min-h-11 items-center rounded-ui px-3 text-[.92rem] font-semibold text-on-light no-underline hover:bg-bg";

// Encabezado de las páginas internas (reservar, mi reserva, políticas…), como el de la portada: barra blanca con la
// franja de colores de las barandas arriba y un filo fino abajo; la marca a la izquierda y, a la derecha, las páginas (en
// escritorio), «Reservar» y el mismo menú de la portada.
export async function SiteHeader() {
  const { c, ...content } = await getSite();
  const pages = explorePages(content);
  return (
    <header className="sticky top-0 z-50 border-b border-(--line) bg-card text-on-light">
      <div aria-hidden="true" className="railing h-1" />
      <div className="flex min-h-[72px] items-center gap-3 gutter-1280 py-2">
        <Link
          href="/"
          aria-label={`${config.name}, inicio`}
          className="flex min-h-11 min-w-0 items-center gap-2.5 no-underline max-[440px]:[&_.brand-eyebrow]:hidden"
        >
          <Brand size={44} wordSize="clamp(1.1rem,calc(4vw + .2rem),1.4rem)" eager />
        </Link>
        <nav aria-label="Principal" className="ml-auto flex items-center gap-1">
          {pages.map((p) => (
            <Link key={p.path} href={p.path} className={`${link} max-xl:hidden`}>
              {p.label}
            </Link>
          ))}
          <Link href="/mi-reserva" className={`${link} max-md:hidden`}>
            Mi reserva
          </Link>
          <a
            href={wa(c.whatsapp)}
            target="_blank"
            rel="noopener"
            aria-label="Escribir por WhatsApp"
            className="btn btn-card btn-icon ml-1 size-11 max-sm:hidden"
          >
            <WhatsAppIcon size={18} />
          </a>
          <Link href="/reservar" className="btn btn-cta ml-1 min-h-11 px-5 text-[.92rem]">
            Reservar
          </Link>
        </nav>
        <SiteMenu pages={pages} hidden={emptySections(content)} />
      </div>
    </header>
  );
}
