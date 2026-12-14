// Cómo llegar: la foto de la entrada en grande, el mapa y la dirección con sus botones. En la portada y en /como-llegar.
import { CopyButton } from "@/components/landing/copy-button";
import { ConsentMap } from "@/components/site/consent-map";
import { PhotoSlot } from "@/components/site/photo-slot";
import { PinIcon } from "@/components/ui/icons";
import { config } from "@/lib/config";
import { dirHref } from "@/lib/format";

const muted = "text-on-light-muted";

// Waze (trazo simple, mismo estilo de los demás íconos).
function WazeIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 17.2c-1.8-.2-3.4-.9-4.4-2.2 1.4-.7 2-1.9 2-3.5a7.5 7.5 0 0 1 15 0c0 3.4-3 5.5-6 6h-3.4" />
      <circle cx="8.6" cy="19" r="1.6" />
      <circle cx="15.6" cy="19" r="1.6" />
      <path d="M9.5 10h.01M14.5 10h.01M10 13c1 .8 3 .8 4 0" />
    </svg>
  );
}

export function LocationDetails({ photo, note }: { photo?: string; note: string }) {
  return (
    <>
      {/* La entrada, en grande: es lo que el huésped busca al llegar. El nombre va sobre el cielo de la foto. */}
      {photo && (
        <figure className="mt-6 flex flex-col gap-2.5">
          <div className="relative aspect-[4/3] overflow-hidden rounded-ui bg-card-muted md:aspect-[16/9]">
            <div className="absolute inset-0 [&_img]:object-[50%_70%]">
              <PhotoSlot id="contact" src={photo} sizes="(min-width: 1360px) 1280px, 100vw" zoom />
            </div>
            <div className="pointer-events-none absolute inset-x-0 top-0 z-2 bg-[linear-gradient(rgb(18_12_8/0.55),transparent)] px-[clamp(18px,4vw,48px)] pt-[clamp(16px,3.2vw,40px)] pb-[clamp(40px,8vw,110px)] text-white">
              <h3 className="font-wordmark text-[clamp(2.1rem,7vw,5.2rem)] leading-none [text-shadow:0_2px_14px_rgb(0_0_0/0.35)]">{config.name}</h3>
            </div>
          </div>
          <figcaption className={`text-[.98rem] font-semibold ${muted}`}>Busca este letrero en la entrada</figcaption>
        </figure>
      )}
      <div className="relative mt-6 aspect-[4/3] overflow-hidden rounded-ui bg-card-muted md:aspect-[16/7]">
        <ConsentMap title={`Mapa de ubicación de ${config.name}`} src={`https://maps.google.com/maps?q=${config.lat},${config.lng}&z=14&output=embed`} />
      </div>
      <div className="mt-6">
        <div className="flex flex-col gap-3">
          <p className="font-extrabold">{config.address}</p>
          {note && <p className={`leading-relaxed ${muted}`}>{note}</p>}
          <p className={`text-[.86rem] tabular-nums ${muted}`}>
            {Math.abs(config.lat).toFixed(4)}° {config.lat >= 0 ? "N" : "S"} · {Math.abs(config.lng).toFixed(4)}° {config.lng >= 0 ? "E" : "O"}
          </p>
          <div className="mt-1 flex flex-wrap gap-2.5">
            <a href={dirHref()} target="_blank" rel="noopener" className="btn btn-card min-h-11 px-4 text-[.92rem]">
              <PinIcon size={17} />
              Google Maps
            </a>
            <a
              href={`https://waze.com/ul?ll=${config.lat},${config.lng}&navigate=yes`}
              target="_blank"
              rel="noopener"
              className="btn btn-card min-h-11 px-4 text-[.92rem]"
            >
              <WazeIcon />
              Waze
            </a>
            <CopyButton text={config.address} label="Copiar dirección" className="btn btn-card min-h-11 gap-2 px-4 text-[.92rem]" />
          </div>
        </div>
      </div>
    </>
  );
}
