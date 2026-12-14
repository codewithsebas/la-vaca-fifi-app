// Piezas que comparten las páginas con tema propio (lib/site-pages.ts): título con migas de pan, enlace a una página y, al final,
// las demás páginas.
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRightIcon } from "@/components/ui/icons";
import type { SitePage } from "@/lib/site-pages";

const muted = "text-on-light-muted";

// Las migas coinciden con las de los datos estructurados (pageLd en lib/server/seo.ts).
export function PageIntro({ page, title, children }: { page: SitePage; title: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3">
      <nav aria-label="Migas de pan" className={`text-[.88rem] font-semibold ${muted}`}>
        <ol className="flex flex-wrap items-center gap-x-2">
          <li>
            <Link href="/" className="inline-flex min-h-8 items-center underline underline-offset-2 hover:text-cta">
              Inicio
            </Link>
          </li>
          <li aria-hidden="true">›</li>
          <li aria-current="page">{page.label}</li>
        </ol>
      </nav>
      <h1 className="page-title text-balance">{title}</h1>
      {children && <div className="max-w-[68ch] text-[1.02rem] leading-relaxed text-pretty">{children}</div>}
    </header>
  );
}

// Enlace a una página desde la sección de la portada que la resume.
export function MoreLink({ page, children }: { page: SitePage; children: ReactNode }) {
  return (
    <p className="mt-6">
      <Link href={page.path} className="inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-2 hover:text-cta">
        {children}
        <ArrowRightIcon size={16} />
      </Link>
    </p>
  );
}

export function PageLinks({ pages, current }: { pages: SitePage[]; current: SitePage }) {
  return (
    <nav aria-labelledby="mas-paginas" className="border-t border-(--line) pt-10">
      <h2 id="mas-paginas" className="h-pro text-[1.2rem]">
        Sigue conociendo La Vaca Fifí
      </h2>
      <ul className="mt-4 flex flex-wrap gap-2.5">
        {pages
          .filter((p) => p.path !== current.path)
          .map((p) => (
            <li key={p.path}>
              <Link href={p.path} className="btn btn-card min-h-11 px-4 text-[.92rem]">
                {p.label}
              </Link>
            </li>
          ))}
      </ul>
    </nav>
  );
}
