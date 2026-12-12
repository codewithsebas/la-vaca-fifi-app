"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { useSite } from "@/components/site/site-provider";
import { saveConsent, useConsent } from "@/lib/client/consent";

// Páginas del equipo y herramientas internas: no llevan el aviso (no son del sitio público).
const INTERNAL = /^\/(admin|login|correos|vista-previa)(\/|$)/;

const GROUPS = [
  {
    id: "necessary",
    title: "Necesarias",
    text: "Mantienen tu reserva mientras la haces, protegen el formulario contra robots (Cloudflare Turnstile) y recuerdan esta elección. Sin ellas el sitio no funciona.",
  },
  {
    id: "preferences",
    title: "Preferencias",
    text: "Guardan en este dispositivo los datos de tu reserva (fechas, cabaña y tus datos de contacto) y las reservas que consultas, para que no tengas que volver a escribirlos.",
  },
  {
    id: "thirdParty",
    title: "Servicios de terceros",
    text: "Muestran el mapa de Google Maps con la ubicación de la finca. Google puede usar sus propias cookies.",
  },
] as const;

// Aviso de cookies del sitio público. Se muestra antes de usar la página: es una ventana modal que deja el resto del
// sitio inerte hasta elegir. «Aceptar todas», «Solo las necesarias» o elegir por grupo. Se vuelve a abrir desde el pie
// de página («Preferencias de cookies»).
export function CookieConsent() {
  const pathname = usePathname();
  const consent = useConsent();
  const { c } = useSite();
  const ref = useRef<HTMLDialogElement>(null);
  const [reopened, setReopened] = useState(false);
  const [custom, setCustom] = useState(false);
  const [choice, setChoice] = useState({ preferences: true, thirdParty: true });

  const internal = INTERNAL.test(pathname ?? "");
  // undefined: aún en el servidor o hidratando (no se sabe si ya eligió).
  const open = !internal && consent !== undefined && (consent === null || reopened);

  useEffect(() => {
    const onOpen = () => {
      const now = consent ?? null;
      setChoice({ preferences: now?.preferences ?? true, thirdParty: now?.thirdParty ?? true });
      setCustom(true);
      setReopened(true);
    };
    window.addEventListener("vf-consent-open", onOpen);
    return () => window.removeEventListener("vf-consent-open", onOpen);
  }, [consent]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const decide = (c: { preferences: boolean; thirdParty: boolean }) => {
    saveConsent(c);
    setReopened(false);
    setCustom(false);
  };

  if (internal) return null;

  return (
    <dialog
      ref={ref}
      aria-labelledby="ck-title"
      aria-describedby="ck-text"
      // Sin Esc: la elección es necesaria para seguir (la primera vez). Al reabrirla, Esc la cierra sin cambios.
      onCancel={(e) => {
        if (!consent) e.preventDefault();
        else setReopened(false);
      }}
      className="site-ui m-auto w-[min(560px,calc(100vw-24px))] max-w-none overflow-hidden rounded-ui border border-(--line) bg-card p-0 text-on-light shadow-[0_24px_60px_-20px_rgb(0_0_0/0.45)] backdrop:bg-[rgb(36_26_20/0.55)] backdrop:backdrop-blur-[2px]"
    >
      <div className="flex max-h-[calc(100dvh-24px)] flex-col overflow-y-auto">
        <div className="flex items-center gap-3 border-b border-(--line) px-6 pt-5 pb-4">
          <Logo size={44} />
          <div className="min-w-0">
            <h2 id="ck-title" className="text-[1.15rem] leading-tight font-extrabold">
              Antes de empezar: cookies y privacidad
            </h2>
            <p className="text-[.84rem] text-on-light-muted">{c.name} · Murillo, Tolima</p>
          </div>
        </div>
        <div className="flex flex-col gap-3 px-6 py-5 text-[.93rem] leading-relaxed">
          <p id="ck-text">
            Usamos cookies y el almacenamiento de tu navegador para que puedas reservar tu cabaña, recordar tus datos si así lo quieres y mostrarte cómo llegar.
            No usamos publicidad ni rastreadores. Tú decides qué aceptas; puedes cambiarlo cuando quieras desde el pie de página.
          </p>
          {custom && (
            <ul className="flex flex-col gap-2">
              {GROUPS.map((g) => {
                const fixed = g.id === "necessary";
                const on = fixed || choice[g.id];
                return (
                  <li key={g.id} className="rounded-ui border border-(--line) bg-bg/60 p-3.5">
                    <label className="flex cursor-pointer items-start justify-between gap-4">
                      <span className="min-w-0">
                        <span className="block font-extrabold">{g.title}</span>
                        <span className="block text-[.86rem] text-on-light-muted">{g.text}</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={fixed}
                        onChange={(e) => !fixed && setChoice((x) => ({ ...x, [g.id]: e.target.checked }))}
                        className="mt-1 size-5 flex-none accent-(--color-accent)"
                        aria-label={fixed ? `${g.title} (siempre activas)` : g.title}
                      />
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-[.84rem] text-on-light-muted">
            Tratamos tus datos según la Ley 1581 de 2012. Lee la{" "}
            <Link href="/privacidad" className="font-bold text-accent underline underline-offset-2" onClick={() => setReopened(false)}>
              política de privacidad
            </Link>
            .
          </p>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-(--line) bg-bg/40 px-6 py-4 sm:flex-row sm:items-center sm:justify-end">
          {custom ? (
            <button type="button" onClick={() => decide(choice)} className="btn btn-card min-h-11 px-5 text-[.92rem]">
              Guardar mi elección
            </button>
          ) : (
            <>
              <button type="button" onClick={() => setCustom(true)} className="btn btn-card min-h-11 px-5 text-[.92rem] sm:mr-auto">
                Elegir
              </button>
              <button type="button" onClick={() => decide({ preferences: false, thirdParty: false })} className="btn btn-card min-h-11 px-5 text-[.92rem]">
                Solo las necesarias
              </button>
            </>
          )}
          <button type="button" autoFocus onClick={() => decide({ preferences: true, thirdParty: true })} className="btn btn-cta min-h-11 px-5 text-[.92rem]">
            Aceptar todas
          </button>
        </div>
      </div>
    </dialog>
  );
}
