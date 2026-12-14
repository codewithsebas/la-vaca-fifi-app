// Secciones de la portada que se administran desde el panel (lib/site-content.ts): naturaleza, galería, experiencias y lugares de
// Murillo, menú del restaurante y preguntas frecuentes. Reciben solo lo publicado; sin contenido, la sección no aparece.
import type { ReactNode } from "react";
import Link from "next/link";
import { Carousel } from "@/components/landing/carousel";
import { MoreLink } from "@/components/site/page-parts";
import { PhotoSlot } from "@/components/site/photo-slot";
import { ArrowRightIcon, ChevronDownIcon, WhatsAppIcon } from "@/components/ui/icons";
import { slugify } from "@/lib/booking";
import { cop, wa } from "@/lib/format";
import { PAGES } from "@/lib/site-pages";
import { menuOf, type GalleryPhoto, type MenuCategory, type MenuItem, type SiteFaq, type SiteHighlight } from "@/lib/site-content";

const muted = "text-on-light-muted";
// Verdes y azules de montaña, para los paisajes dibujados.
const TONES = ["var(--c-green)", "var(--c-blue)", "#6d8a3a", "#3f7f86"];

export function SectionTitle({ id, children, className = "" }: { id: string; children: ReactNode; className?: string }) {
  return (
    <h2 id={id} className={`h-pro text-[clamp(1.35rem,2vw,1.6rem)] leading-tight ${className}`}>
      <span aria-hidden="true" className="railing mb-3 block h-1.5 w-14 rounded-full" />
      {children}
    </h2>
  );
}

const section = "scroll-mt-20 border-t border-(--line) py-12";

// Cordillera dibujada: ocupa el lugar de una foto que el equipo aún no sube. Decorativa, con el color de su tarjeta.
function Ridge({ tone }: { tone: string }) {
  const mix = (n: number) => `color-mix(in srgb, ${tone} ${n}%, #f7efe0)`;
  return (
    <svg aria-hidden="true" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full">
      <rect width="400" height="300" fill={mix(16)} />
      <circle cx="306" cy="74" r="27" fill="#f2b705" opacity=".75" />
      <path d="M0 196 88 120l52 44 66-92 70 88 46-38 78 70v108H0z" fill={mix(34)} />
      <path d="m206 72 26 33-14 9-12-9-13 10-12-9z" fill="#fffdf8" />
      <path d="M0 232c60-44 108-40 164-8s118 22 236-28v104H0z" fill={mix(58)} />
      <path d="M0 268c90-30 150-18 214-2s122 8 186-14v48H0z" fill={mix(84)} />
    </svg>
  );
}

// Foto de una tarjeta. Con foto, al tocarla se abre la galería.
function CardPhoto({ h, tone, sizes }: { h: Pick<SiteHighlight, "photo" | "photoAlt" | "title">; tone: string; sizes: string }) {
  return h.photo ? (
    <div className="absolute inset-0 transition-transform duration-700 ease-out motion-safe:group-hover:scale-[1.04]">
      <PhotoSlot src={h.photo} alt={h.photoAlt || `${h.title} en Murillo, Tolima`} sizes={sizes} quality={75} zoom />
    </div>
  ) : (
    <Ridge tone={tone} />
  );
}

/* ───────────── Naturaleza ───────────── */

// La primera tarjeta, grande; las demás, en columna a su lado. El texto va sobre la foto, con un degradado que lo sostiene.
export function NatureSection({ items }: { items: SiteHighlight[] }) {
  if (!items.length) return null;
  return (
    <section id="naturaleza" data-zone="naturaleza" aria-labelledby="naturaleza-title" className={section}>
      <SectionTitle id="naturaleza-title">La montaña empieza en tu balcón</SectionTitle>
      <p className={`mt-1.5 max-w-[70ch] ${muted}`}>
        Hospedarte aquí es despertar en medio de la naturaleza: alojamiento con vista a las montañas del norte del Tolima, camino al Nevado del Ruiz.
      </p>
      <ul className={`mt-6 grid gap-3 md:gap-4 ${items.length > 1 ? "md:grid-cols-2" : ""}`}>
        {items.map((h, i) => (
          <li
            key={h.id}
            className={`reveal-on-scroll group relative isolate flex min-h-[320px] overflow-hidden rounded-ui bg-card-muted md:min-h-[260px] ${i === 0 && items.length > 2 ? "md:row-span-2 md:min-h-[540px]" : ""}`}
          >
            <CardPhoto h={h} tone={TONES[i % TONES.length]} sizes="(min-width: 1360px) 632px, (min-width: 768px) 50vw, 100vw" />
            <div className="pointer-events-none relative z-2 mt-auto w-full bg-[linear-gradient(transparent,rgb(18_12_8/0.5)_35%,rgb(18_12_8/0.8))] p-5 pt-20 text-white md:p-6 md:pt-24">
              <h3 className="h-pro text-[1.3rem] leading-tight">{h.title}</h3>
              {h.description && <p className="mt-1.5 max-w-[52ch] text-[.94rem] leading-relaxed text-pretty text-white/92">{h.description}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ───────────── Galería ───────────── */

export function GallerySection({ photos }: { photos: GalleryPhoto[] }) {
  if (!photos.length) return null;
  return (
    <section id="finca" data-zone="finca" aria-labelledby="finca-title" className={section}>
      <SectionTitle id="finca-title">Aquí se descansa en familia</SectionTitle>
      <p className={`mt-1.5 max-w-[70ch] ${muted}`}>
        Desayunos con vista a la montaña, un parque para que los niños jueguen, jardines llenos de flores y el ambiente de una finca de Murillo. Toca una foto
        para verla completa.
      </p>
      <Carousel label="Fotos de La Vaca Fifí" className="mt-6">
        {photos.map((g, i) => (
          <li key={g.id} className="w-[82%] flex-none snap-start sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)]">
            <figure className="flex flex-col gap-2.5">
              <div className="group relative aspect-[4/3] overflow-hidden rounded-ui bg-card-muted">
                <div className="absolute inset-0 transition-transform duration-700 ease-out motion-safe:group-hover:scale-[1.04]">
                  <PhotoSlot
                    src={g.photo}
                    alt={g.alt || `Foto ${i + 1} de La Vaca Fifí en Murillo, Tolima`}
                    sizes="(min-width: 1360px) 416px, (min-width: 1024px) 32vw, (min-width: 640px) 48vw, 82vw"
                    quality={75}
                    zoom
                  />
                </div>
              </div>
              {g.alt && <figcaption className="text-[.94rem] font-semibold">{g.alt}</figcaption>}
            </figure>
          </li>
        ))}
      </Carousel>
    </section>
  );
}

/* ───────────── Qué hacer en Murillo ───────────── */

export function ExperienceGrid({ items }: { items: SiteHighlight[] }) {
  return (
    <ul className="mt-6 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((h, i) => (
        <li key={h.id} className="reveal-on-scroll flex gap-4 max-sm:items-start sm:flex-col sm:gap-3">
          <div className="group relative aspect-square w-[112px] flex-none overflow-hidden rounded-ui bg-card-muted sm:aspect-[4/3] sm:w-full">
            <CardPhoto h={h} tone={TONES[i % TONES.length]} sizes="(min-width: 1360px) 302px, (min-width: 1024px) 24vw, (min-width: 640px) 48vw, 112px" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[1.04rem] leading-snug font-extrabold text-balance">{h.title}</h3>
            {h.description && <p className={`mt-1 text-[.92rem] leading-relaxed text-pretty ${muted}`}>{h.description}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

// Un lugar de Murillo: en el carrusel de la portada y en la guía (/que-hacer-en-murillo).
export function PlaceCard({ h, i }: { h: SiteHighlight; i: number }) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-ui border border-(--line) bg-card">
      <div className="group relative aspect-[4/3] overflow-hidden bg-card-muted">
        <CardPhoto h={h} tone={TONES[(i + 1) % TONES.length]} sizes="(min-width: 1360px) 416px, (min-width: 1024px) 32vw, (min-width: 640px) 48vw, 82vw" />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-5">
        <h3 className="h-pro text-[1.15rem] leading-tight">{h.title}</h3>
        {h.description && <p className={`text-[.93rem] leading-relaxed text-pretty ${muted}`}>{h.description}</p>}
      </div>
    </article>
  );
}

export const placeAnchor = (h: SiteHighlight) => `lugar-${slugify(h.title)}`;

// `children`: los enlaces a las cabañas y a la reserva.
export function StayBanner({ children }: { children: ReactNode }) {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-ui bg-[color-mix(in_srgb,var(--c-green)_10%,var(--color-card))] px-6 py-5">
      <p className="max-w-[60ch]">
        <strong className="block font-extrabold">Quédate cerca de todo</strong>
        <span className={muted}>Duerme en una cabaña con desayuno incluido y sal a recorrer Murillo sin afán.</span>
      </p>
      <span className="flex flex-wrap gap-2.5">{children}</span>
    </div>
  );
}

export function MurilloSection({ experiences, places, canBook }: { experiences: SiteHighlight[]; places: SiteHighlight[]; canBook: boolean }) {
  if (!experiences.length && !places.length) return null;
  return (
    <div id="que-hacer-en-murillo" className="scroll-mt-20">
      {experiences.length > 0 && (
        <section id="experiencias" data-zone="experiencias" aria-labelledby="experiencias-title" className={section}>
          <SectionTitle id="experiencias-title">Experiencias que puedes vivir en Murillo</SectionTitle>
          <p className={`mt-1.5 max-w-[70ch] ${muted}`}>
            ¿Qué hacer en Murillo, Tolima? Caminar, mirar aves, conocer el campo y bajar el ritmo. Te ayudamos a armar el plan según el clima y con quién
            vengas.
          </p>
          <ExperienceGrid items={experiences} />
          <MoreLink page={PAGES.murillo}>Qué hacer en Murillo</MoreLink>
        </section>
      )}
      {places.length > 0 && (
        <section id="lugares" data-zone="lugares" aria-labelledby="lugares-title" className={section}>
          <SectionTitle id="lugares-title">Descubre los lugares que hacen especial a Murillo</SectionTitle>
          <p className={`mt-1.5 max-w-[70ch] ${muted}`}>
            Del pueblo de casas de colores al páramo del Nevado del Ruiz. Antes de salir, pregúntanos por el estado de la vía y el clima del día.
          </p>
          <Carousel label="Lugares para visitar en Murillo" className="mt-6">
            {places.map((h, i) => (
              <li key={h.id} id={placeAnchor(h)} className="w-[82%] flex-none snap-start scroll-mt-24 sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)]">
                <PlaceCard h={h} i={i} />
              </li>
            ))}
          </Carousel>
          <MoreLink page={PAGES.murillo}>Guía de lugares para visitar en Murillo</MoreLink>
          {canBook && (
            <StayBanner>
              <Link href={PAGES.cabins.path} className="btn btn-card min-h-12 px-5">
                Ver las cabañas
              </Link>
              <a href="#reserva" className="btn btn-cta min-h-12 px-6">
                Consultar fechas
              </a>
            </StayBanner>
          )}
        </section>
      )}
    </div>
  );
}

/* ───────────── Menú ───────────── */

type MenuProps = { categories: MenuCategory[]; items: MenuItem[]; whatsapp: string };

export function MenuSection(props: MenuProps) {
  if (!props.items.length) return null;
  return (
    <section id="menu" data-zone="menu" aria-labelledby="menu-title" className={section}>
      <SectionTitle id="menu-title">El menú de la Mucura en la Vaca Fifí</SectionTitle>
      <p className={`mt-1.5 max-w-[70ch] ${muted}`}>Comida casera recién hecha, para huéspedes y para quienes pasan por la vía a Murillo.</p>
      <MenuDishes {...props} />
    </section>
  );
}

// Los platos por categoría. `page`: en /menu, donde cada categoría es un título de segundo nivel.
export function MenuDishes({ categories, items, whatsapp, page = false }: MenuProps & { page?: boolean }) {
  const menu = menuOf({ menuCategories: categories, menuItems: items }).filter((m) => m.items.length);
  const anchor = (c: MenuCategory) => `menu-${slugify(c.name)}`;
  const [Category, Dish] = page ? (["h2", "h3"] as const) : (["h3", "h4"] as const);
  return (
    <>
      {menu.length > 1 && (
        <nav aria-label="Categorías del menú" className="-mx-4 mt-5 no-scrollbar flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          {menu.map(({ category: c }) => (
            <a key={c.id} href={`#${anchor(c)}`} className="btn btn-card min-h-11 flex-none px-4 text-[.92rem]">
              {c.name}
            </a>
          ))}
        </nav>
      )}
      <div className="mt-8 flex flex-col gap-10">
        {menu.map(({ category: c, items: dishes }) => (
          <div key={c.id} id={anchor(c)} role="group" aria-labelledby={`${anchor(c)}-title`} className="scroll-mt-20">
            <Category id={`${anchor(c)}-title`} className="text-[1.15rem] font-extrabold">
              {c.name}
            </Category>
            {c.description && <p className={`text-[.92rem] ${muted}`}>{c.description}</p>}
            <ul className="mt-3 grid gap-x-12 md:grid-cols-2">
              {dishes.map((d) => (
                <li key={d.id} className="flex gap-4 border-t border-(--line) py-4">
                  <div className="min-w-0 flex-1">
                    <Dish className="leading-snug font-bold">{d.name}</Dish>
                    {d.description && <p className={`mt-1 text-[.92rem] leading-relaxed text-pretty whitespace-pre-line ${muted}`}>{d.description}</p>}
                    <p className="mt-1.5 font-extrabold tabular-nums">{cop(d.price)}</p>
                  </div>
                  {d.photo && (
                    <div className="relative size-[104px] flex-none overflow-hidden rounded-ui bg-card-muted sm:size-[120px]">
                      <PhotoSlot src={d.photo} alt={`${d.name}, en el restaurante de La Vaca Fifí`} sizes="120px" quality={75} zoom />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <a
        href={wa(whatsapp, "Hola, quiero información del menú del restaurante.")}
        target="_blank"
        rel="noopener"
        className="btn btn-card mt-8 min-h-12 px-6 text-[.95rem]"
      >
        <WhatsAppIcon size={17} />
        Pregunta por el menú del día
      </a>
    </>
  );
}

/* ───────────── Preguntas frecuentes ───────────── */

export function FaqSection({ faqs, whatsapp }: { faqs: SiteFaq[]; whatsapp: string }) {
  if (!faqs.length) return null;
  return (
    <section
      id="preguntas"
      data-zone="preguntas"
      aria-labelledby="preguntas-title"
      className={`${section} grid items-start gap-x-16 gap-y-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]`}
    >
      <div>
        <SectionTitle id="preguntas-title">Preguntas frecuentes</SectionTitle>
        <p className={`mt-1.5 ${muted}`}>Lo que más nos preguntan antes de venir.</p>
        <a
          href={wa(whatsapp, "Hola, tengo una pregunta antes de reservar.")}
          target="_blank"
          rel="noopener"
          className="mt-4 inline-flex min-h-11 items-center gap-2 font-bold underline underline-offset-2"
        >
          ¿Otra duda? Escríbenos
          <ArrowRightIcon size={16} />
        </a>
      </div>
      <div className="flex flex-col divide-y divide-(--line) rounded-ui border border-(--line) bg-card">
        {faqs.map((f, i) => (
          <details key={f.id} name="preguntas" open={i === 0} className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-ui px-5 py-3 [&::-webkit-details-marker]:hidden">
              <h3 className="font-bold">{f.question}</h3>
              <ChevronDownIcon size={18} className="flex-none transition-transform duration-200 group-open:rotate-180" />
            </summary>
            <p className={`px-5 pb-5 leading-relaxed whitespace-pre-line ${muted}`}>{f.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
