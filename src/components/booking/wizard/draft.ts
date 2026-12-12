"use client";

// Reserva en curso guardada en este dispositivo: fechas, huéspedes, cabaña (o el reparto del grupo), el paso y todos los
// datos del formulario. Así, si la persona cierra la pestaña o vuelve otro día, sigue donde iba. Va en localStorage con el
// permiso de «preferencias» del aviso de cookies; sin él, solo mientras la pestaña esté abierta (sessionStorage). Se borra
// al confirmar la reserva o con «Empezar de nuevo». Nunca guarda el campo trampa para robots ni la verificación antispam.
import { prefStorage } from "@/lib/client/consent";
import { isISO, todayISO } from "@/lib/format";
import type { GroupRow } from "@/components/booking/wizard/group";
import { EMPTY_FORM, type Form } from "@/components/booking/wizard/form";

export const DRAFT_KEY = "vf-reserva-borrador";
const VERSION = 1;
// Un borrador viejo ya no ayuda: las tarifas y la disponibilidad cambiaron.
const MAX_AGE_MS = 30 * 864e5;

export type Draft = {
  v: number;
  savedAt: string;
  ci: string | null;
  co: string | null;
  adults: number;
  children: number;
  type: string | null;
  rows: GroupRow[] | null;
  step: number;
  form: Omit<Form, "website">;
};

export function readDraftRaw(): string | null {
  try {
    return prefStorage()?.getItem(DRAFT_KEY) ?? null;
  } catch {
    return null;
  }
}

// Valida lo leído: fechas pasadas se descartan (los datos de la persona se conservan).
export function parseDraft(raw: string | null): Draft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Draft;
    if (d?.v !== VERSION || Date.now() - Date.parse(d.savedAt) > MAX_AGE_MS) return null;
    const today = todayISO();
    const datesOk = isISO(d.ci) && d.ci >= today && isISO(d.co) && d.co > d.ci;
    const form = { ...EMPTY_FORM, ...(d.form ?? {}), website: "" };
    return {
      ...d,
      ci: datesOk ? d.ci : null,
      co: datesOk ? d.co : null,
      adults: Math.max(1, Math.min(40, Number(d.adults) || 2)),
      children: Math.max(0, Math.min(40, Number(d.children) || 0)),
      step: datesOk ? Math.min(3, Math.max(1, Number(d.step) || 1)) : 1,
      form,
    };
  } catch {
    return null;
  }
}

export function saveDraft(d: Omit<Draft, "v" | "savedAt">) {
  const { website: _honeypot, ...form } = d.form as Form;
  void _honeypot;
  try {
    prefStorage()?.setItem(DRAFT_KEY, JSON.stringify({ ...d, form, v: VERSION, savedAt: new Date().toISOString() }));
  } catch {}
}

export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {}
}

// ¿Tiene algo que valga la pena retomar?
export const hasProgress = (d: Draft) => !!(d.ci || d.form.fullName || d.form.email || d.form.phone || d.form.docNumber);
