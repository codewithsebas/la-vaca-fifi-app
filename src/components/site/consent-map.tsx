"use client";

import { PinIcon } from "@/components/ui/icons";
import { saveConsent, useConsent } from "@/lib/client/consent";

// Mapa de Google Maps solo con el permiso de «servicios de terceros» (aviso de cookies). Sin él, un recuadro con el
// botón para mostrarlo, que guarda ese permiso.
export function ConsentMap({ src, title }: { src: string; title: string }) {
  const consent = useConsent();
  if (consent?.thirdParty)
    return <iframe title={title} src={src} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="absolute inset-0 size-full border-0" />;
  return (
    <div className="absolute inset-0 grid place-items-center p-6 text-center">
      <div className="flex max-w-[380px] flex-col items-center gap-3">
        <PinIcon size={28} />
        <p className="text-[.92rem]">El mapa lo muestra Google Maps, que puede usar sus propias cookies.</p>
        {consent !== undefined && (
          <button
            type="button"
            onClick={() => saveConsent({ preferences: consent?.preferences ?? false, thirdParty: true })}
            className="btn btn-card min-h-11 px-5 text-[.92rem]"
          >
            Mostrar el mapa
          </button>
        )}
      </div>
    </div>
  );
}

// Enlace del pie de página para volver a elegir.
export function CookieSettingsLink({ className = "" }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event("vf-consent-open"))} className={`text-left ${className}`}>
      Preferencias de cookies
    </button>
  );
}
