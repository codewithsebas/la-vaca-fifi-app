"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { useSite } from "@/components/site/site-provider";
import { LockIcon, MenuIcon, PhoneIcon, WhatsAppIcon } from "@/components/ui/icons";
import { tel, wa } from "@/lib/format";

// Secciones de la portada que no tienen página propia.
const SECTIONS = [
  ["servicios", "Lo que ofrecemos"],
  ["finca", "Galería"],
  ["preguntas", "Preguntas frecuentes"],
  ["antes-de-venir", "Antes de venir"],
] as const;

type Props = {
  pages: { path: string; label: string }[]; // explorePages (lib/site-pages.ts)
  hidden?: string[]; // secciones de la portada sin contenido publicado
  home?: boolean; // en la portada, las secciones se abren sin salir de ella
};

// Menú del sitio, el mismo en la portada y en las páginas internas: botón en píldora que abre la lista de páginas, las secciones
// de la portada y los contactos (Esc, un clic afuera o el mismo botón lo cierran). La lista está siempre en el HTML, oculta
// mientras no se abre: así Google encuentra los enlaces a cada página.
export function SiteMenu({ pages, hidden: empty = [], home = false }: Props) {
  const { c } = useSite();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const item = "flex min-h-11 items-center gap-2.5 px-4 text-[.95rem] text-on-light no-underline hover:bg-bg";
  const rule = <span aria-hidden="true" className="my-2 h-px flex-none bg-(--line)" />;

  return (
    <div ref={menu} className="relative">
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls="menu-fifi"
        aria-label={open ? "Cerrar menú" : "Abrir menú"}
        onClick={() => setOpen((v) => !v)}
        className={`flex min-h-12 items-center gap-2.5 rounded-ui border border-(--line-strong) bg-card py-1.5 pr-1.5 pl-3.5 text-on-light transition-shadow hover:shadow-[0_2px_4px_rgb(0_0_0/0.18)] ${home ? "" : "max-sm:px-3.5"}`}
      >
        <MenuIcon size={18} />
        {/* En las páginas internas del celular no cabe junto a «Reservar». */}
        <Logo size={32} className={home ? "" : "max-sm:hidden"} />
      </button>
      <div
        id="menu-fifi"
        hidden={!open}
        className="absolute top-[calc(100%+8px)] right-0 z-50 flex max-h-[calc(100svh-100px)] w-[260px] flex-col overflow-y-auto overscroll-contain rounded-ui border border-(--line) bg-card py-2 shadow-[0_2px_16px_rgb(0_0_0/0.14)] motion-safe:animate-pop-in"
      >
        {home ? (
          <a href="#reserva" onClick={close} className={`${item} font-extrabold`}>
            Reservar cabaña
          </a>
        ) : (
          <Link href="/reservar" onClick={close} className={`${item} font-extrabold`}>
            Reservar cabaña
          </Link>
        )}
        <Link href="/mi-reserva" onClick={close} className={item}>
          Consultar mi reserva
        </Link>
        <Link href="/mi-reserva?accion=cancelar" onClick={close} className={item}>
          Cancelar mi reserva
        </Link>
        {rule}
        <nav aria-label="Páginas" className="flex flex-col">
          {!home && (
            <Link href="/" onClick={close} className={item}>
              Inicio
            </Link>
          )}
          {pages.map((p) => (
            <Link key={p.path} href={p.path} onClick={close} className={item}>
              {p.label}
            </Link>
          ))}
        </nav>
        {rule}
        <nav aria-label="Secciones de la portada" className="flex flex-col">
          {SECTIONS.filter(([id]) => !empty.includes(id)).map(([id, label]) =>
            home ? (
              <a key={id} href={`#${id}`} onClick={close} className={item}>
                {label}
              </a>
            ) : (
              <Link key={id} href={`/#${id}`} onClick={close} className={item}>
                {label}
              </Link>
            ),
          )}
        </nav>
        {rule}
        <a href={wa(c.whatsapp, "Hola, quiero información.")} target="_blank" rel="noopener" className={item}>
          <WhatsAppIcon size={17} />
          Escribir por WhatsApp
        </a>
        <a href={tel(c.phones[0])} className={`${item} tabular-nums`}>
          <PhoneIcon size={16} />
          {c.phones[0]}
        </a>
        {rule}
        {/* Acceso del equipo: el panel pide iniciar sesión. */}
        <div className="px-3 pb-1">
          <Link
            href="/admin"
            onClick={close}
            className="flex min-h-11 items-center justify-center gap-2 rounded-ui bg-on-dark px-4 text-[.92rem] font-bold text-card no-underline transition-colors hover:bg-[color-mix(in_srgb,var(--color-on-dark)_86%,#fff)]"
          >
            <LockIcon size={15} />
            Acceder al panel
          </Link>
        </div>
      </div>
    </div>
  );
}
