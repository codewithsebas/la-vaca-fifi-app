"use client";

// Consentimiento de cookies y almacenamiento del sitio público (Ley 1581 de 2012 y Decreto 1377 de 2013: la autorización
// es previa, expresa e informada). Se guarda en este navegador (localStorage y una cookie de primera parte, 6 meses) y se
// vuelve a pedir si cambia la versión de la política.
//   necesarias: siempre (la reserva en curso, la protección contra bots y esta misma elección).
//   preferencias: guardar en este dispositivo los datos de la reserva y las reservas consultadas, para no volver a escribirlos.
//   terceros: el mapa de Google Maps, que puede usar sus propias cookies.
import { useSyncExternalStore } from "react";

export const CONSENT_VERSION = 1;
const KEY = "vf-consent";
const COOKIE = "vf_consent";
const MAX_AGE = 60 * 60 * 24 * 182;

export type Consent = { v: number; at: string; preferences: boolean; thirdParty: boolean };

const listeners = new Set<() => void>();

function read(): Consent | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || "null") as Consent | null;
    return c && c.v === CONSENT_VERSION ? c : null;
  } catch {
    return null;
  }
}

// Instantánea estable para useSyncExternalStore (el mismo texto, el mismo objeto).
let cacheRaw: string | null | undefined;
let cache: Consent | null = null;
function snapshot(): Consent | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {}
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cache = read();
  }
  return cache;
}

export function saveConsent(choice: { preferences: boolean; thirdParty: boolean }) {
  const c: Consent = { v: CONSENT_VERSION, at: new Date().toISOString(), ...choice };
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
    document.cookie = `${COOKIE}=${c.preferences ? "p" : ""}${c.thirdParty ? "t" : ""}${CONSENT_VERSION}; Max-Age=${MAX_AGE}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  } catch {}
  // Sin preferencias, se borra lo que se había guardado para completar formularios.
  if (!c.preferences) forgetPreferences();
  listeners.forEach((l) => l());
}

// Vuelve a abrir el aviso (enlace «Preferencias de cookies» del pie de página).
export function reopenConsent() {
  window.dispatchEvent(new Event("vf-consent-open"));
}

function subscribe(l: () => void) {
  listeners.add(l);
  addEventListener("storage", l);
  return () => {
    listeners.delete(l);
    removeEventListener("storage", l);
  };
}

// null en el servidor y mientras la persona no ha elegido.
export function useConsent(): Consent | null | undefined {
  return useSyncExternalStore(subscribe, snapshot, () => undefined);
}

export const consentNow = () => read();
export const allowsPreferences = () => !!read()?.preferences;

// Almacenamiento de preferencias: localStorage con permiso; si no, solo mientras la pestaña esté abierta (sessionStorage).
export const prefStorage = (): Storage | null => {
  try {
    return allowsPreferences() ? localStorage : sessionStorage;
  } catch {
    return null;
  }
};

const PREFERENCE_KEYS = ["vf-mis-reservas", "vf-reserva-borrador"];
function forgetPreferences() {
  try {
    for (const k of PREFERENCE_KEYS) localStorage.removeItem(k);
  } catch {}
}
