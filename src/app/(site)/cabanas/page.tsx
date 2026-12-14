import type { Metadata } from "next";
import Link from "next/link";
import { PhotoLightbox } from "@/components/landing/photo-lightbox";
import { JsonLd } from "@/components/site/json-ld";
import { PageIntro, PageLinks } from "@/components/site/page-parts";
import { PhotoSlot } from "@/components/site/photo-slot";
import { CheckIcon } from "@/components/ui/icons";
import { personRatesText, slugify } from "@/lib/booking";
import type { Cabin } from "@/lib/config";
import { cop } from "@/lib/format";
import { getSiteCabins } from "@/lib/server/cabins";
import { pageLd, pageMetadata } from "@/lib/server/seo";
import { getSite } from "@/lib/server/site";
import { PAGES, explorePages } from "@/lib/site-pages";

export const metadata: Metadata = pageMetadata(PAGES.cabins);

const muted = "text-on-light-muted";

// Una cabaña completa: más fotos que en la portada, lo que incluye, el precio según las personas y su enlace para reservar.
function CabinDetail({ c, first }: { c: Cabin; first: boolean }) {
  const [main, ...more] = c.photos;
  const id = `cabana-${slugify(c.full)}`;
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="grid scroll-mt-24 gap-x-10 gap-y-5 border-t border-(--line) pt-10 lg:grid-cols-2">
      <div className="flex flex-col gap-2">
        <div className="relative aspect-[4/3] overflow-hidden rounded-ui bg-card-muted">
          <PhotoSlot
            src={main}
            alt={`${c.full} de La Vaca Fifí`}
            placeholder={`Foto real: ${c.full.toLowerCase()}`}
            sizes="(min-width: 1360px) 620px, (min-width: 1024px) 48vw, 100vw"
            preload={first}
            zoom
          />
        </div>
        {more.length > 0 && (
          <ul className="grid grid-cols-4 gap-2">
            {more.slice(0, 4).map((src, i) => (
              <li key={src} className="relative aspect-[4/3] overflow-hidden rounded-ui bg-card-muted">
                <PhotoSlot src={src} alt={`${c.full}, foto ${i + 2}`} sizes="(min-width: 1360px) 150px, (min-width: 1024px) 12vw, 25vw" quality={75} zoom />
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-col items-start gap-4">
        <div>
          <h2 id={`${id}-title`} className="h-pro text-[clamp(1.35rem,2vw,1.6rem)] leading-tight">
            {c.full}
          </h2>
          <p className={`mt-1 font-semibold ${muted}`}>{`Hasta ${c.max} personas`}</p>
        </div>
        {c.description && <p className="max-w-[60ch] leading-relaxed text-pretty">{c.description}</p>}
        {c.features.length > 0 && (
          <ul aria-label={`Lo que incluye la ${c.full}`} className="grid w-full gap-x-6 gap-y-2 sm:grid-cols-2">
            {c.features.map((x) => (
              <li key={x} className="flex items-start gap-2.5">
                <CheckIcon size={18} className="mt-0.5 text-(--c-green)" />
                {x}
              </li>
            ))}
          </ul>
        )}
        <div>
          <p>
            <strong className="text-[1.2rem] font-extrabold tabular-nums">{cop(c.couple)}</strong> {`la noche para ${c.fromGuests ?? 2}`}
          </p>
          {(c.tiers || c.max > 2) && <p className={`text-[.88rem] ${muted}`}>{c.tiers ? personRatesText(c.tiers) : `${cop(c.extra)} por persona adicional`}</p>}
        </div>
        <Link href={`/reservar?type=${encodeURIComponent(c.id)}`} className="btn btn-cta min-h-12 px-6">
          {`Reservar ${c.full}`}
        </Link>
      </div>
    </section>
  );
}

export default async function CabinsPage() {
  const [cabins, { c, ...content }] = await Promise.all([getSiteCabins(), getSite()]);
  return (
    <main className="flex flex-col gap-10 gutter-1280 pt-6 pb-[72px]">
      <JsonLd data={pageLd(PAGES.cabins, "alojamiento")} />
      <PageIntro
        page={PAGES.cabins}
        title={
          <>
            Cabañas <span className="text-accent">en Murillo, Tolima</span>
          </>
        }
      >
        <p>Compara las cabañas de La Vaca Fifí: cuántas personas caben, qué incluye cada una y cuánto vale la noche. Toca una foto para verla completa.</p>
      </PageIntro>
      {cabins.length ? (
        cabins.map((x, i) => <CabinDetail key={x.id} c={x} first={i === 0} />)
      ) : (
        <p className="font-bold">Muy pronto publicaremos las cabañas. Escríbenos por WhatsApp para reservar.</p>
      )}
      <section aria-labelledby="antes-title" className="border-t border-(--line) pt-10">
        <h2 id="antes-title" className="h-pro text-[1.2rem]">
          Antes de reservar
        </h2>
        <ul className="mt-3 flex flex-col gap-1.5 leading-relaxed">
          <li>{`Check-in: ${c.checkIn}`}</li>
          <li>{`Check-out: ${c.checkOut}`}</li>
          <li>{`Apartas tus fechas en línea y pagas un abono del ${c.depositPct} %.`}</li>
          <li>
            Lee las{" "}
            <Link href="/politicas" className="font-bold underline underline-offset-2">
              políticas de reserva
            </Link>
            : cambios de fecha, mascotas y niños.
          </li>
        </ul>
      </section>
      <PageLinks pages={explorePages(content)} current={PAGES.cabins} />
      <PhotoLightbox photos={[...new Set(cabins.flatMap((x) => x.photos))]} />
    </main>
  );
}
