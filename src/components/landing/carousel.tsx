"use client";

// Carrusel de la portada: desplazamiento nativo con ajuste (deslizar en el celular, rueda o teclado en el computador) y, encima,
// flechas y una barra de avance. Sin JavaScript se sigue pudiendo desplazar. Cada hijo directo es una diapositiva.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Carousel({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  const track = useRef<HTMLUListElement>(null);
  // Parte visible y posición, de 0 a 1; `fits`: todo cabe y no hacen falta los controles.
  const [view, setView] = useState({ size: 1, at: 0, fits: true });

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const room = el.scrollWidth - el.clientWidth;
    const next = { size: el.clientWidth / el.scrollWidth, at: room > 0 ? Math.min(1, Math.max(0, el.scrollLeft / room)) : 0, fits: room <= 4 };
    setView((v) => (Math.abs(v.at - next.at) < 0.002 && Math.abs(v.size - next.size) < 0.002 && v.fits === next.fits ? v : next));
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      el.removeEventListener("scroll", onScroll);
    };
  }, [measure, children]);

  // Avanza las diapositivas que se ven completas (al menos una).
  const go = (dir: 1 | -1) => {
    const el = track.current;
    const slide = el?.firstElementChild as HTMLElement | null;
    if (!el || !slide) return;
    const step = slide.offsetWidth + (parseFloat(getComputedStyle(el).columnGap) || 0);
    el.scrollBy({ left: dir * step * Math.max(1, Math.floor((el.clientWidth + 1) / step)), behavior: calm() ? "instant" : "smooth" });
  };

  const arrow = "btn btn-card btn-icon size-11 disabled:opacity-35";
  return (
    <div role="group" aria-roledescription="carrusel" aria-label={label} className={className}>
      <ul
        ref={track}
        tabIndex={view.fits ? undefined : 0}
        aria-label={label}
        className="-mx-4 no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto overscroll-x-contain px-4 md:mx-0 md:scroll-px-0 md:px-0"
      >
        {children}
      </ul>
      <div className={`mt-5 flex items-center gap-4 ${view.fits ? "hidden" : ""}`}>
        <span aria-hidden="true" className="relative h-1 flex-1 overflow-hidden rounded-full bg-(--line)">
          <span
            className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-[#1f6fc4]"
            style={{ transform: `translateX(${view.at * (1 - view.size) * 100}%) scaleX(${view.size})` }}
          />
        </span>
        <span className="flex gap-2">
          <button type="button" aria-label="Ver anteriores" disabled={view.at <= 0.002} onClick={() => go(-1)} className={arrow}>
            <ChevronLeftIcon size={18} />
          </button>
          <button type="button" aria-label="Ver siguientes" disabled={view.at >= 0.998} onClick={() => go(1)} className={arrow}>
            <ChevronRightIcon size={18} />
          </button>
        </span>
      </div>
    </div>
  );
}
