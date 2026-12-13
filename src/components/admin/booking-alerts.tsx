"use client";

// Avisos para que Booking no venda dos veces una cabaña. Booking lee el calendario del panel cada cierto tiempo (a veces
// horas): entre una lectura y otra puede vender noches que el panel o la web ya vendieron.
//   · Posible sobreventa: Booking ya ocupó una noche que tiene una reserva del panel o la web. Se queda a la vista hasta que
//     el equipo mueva una de las dos, con las cabañas libres para reubicar.
//   · Booking aún no lo sabe: reservas del panel o la web, para pronto o en temporada, creadas o cambiadas después de la
//     última lectura de Booking. Conviene cerrarlas a mano en el calendario de Booking.
import { useEffect, useMemo, useState } from "react";
import { BookingIcon, ExternalLinkIcon, WarningIcon } from "@/components/ui/icons";
import { api } from "@/lib/client/api";
import { addDays, fmtDate, plural, timeAgo } from "@/lib/format";
import { bookingClashes, needsBookingClose } from "@/lib/occupancy";
import type { BookingPending, Reservation } from "@/lib/types";
import { useAdmin } from "@/components/admin/context";
import { readPref, usePref, writePref } from "@/components/admin/prefs";
import { Button, Callout, Card, CardHeader, buttonClass } from "@/components/admin/ui";

// Calendario del extranet (el número es el del alojamiento en Booking; si la sesión venció, Booking pide entrar primero).
export const BOOKING_CALENDAR_URL = "https://admin.booking.com/hotel/hoteladmin/extranet_ng/manage/calendar/index.html?hotel_id=13389319&lang=es";

// Reservas que alguien ya cerró a mano en Booking (código → cuándo cambió la reserva): si vuelve a cambiar, se avisa de nuevo.
const CLOSED_KEY = "vf-admin-booking-closed";
const readClosed = (): Record<string, string> => {
  try {
    return JSON.parse(readPref(CLOSED_KEY, "{}"));
  } catch {
    return {};
  }
};

const REFRESH_MS = 5 * 60e3;

function OpenBooking({ label = "Abrir el calendario de Booking" }: { label?: string }) {
  return (
    <a href={BOOKING_CALENDAR_URL} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "sm", "gap-1.5")}>
      <ExternalLinkIcon size={14} />
      {label}
    </a>
  );
}

export function BookingAlerts() {
  return (
    <>
      <ClashCard />
      <PendingCard />
    </>
  );
}

function ClashCard() {
  const { data, today, cabinLabel, openReservation } = useAdmin();
  const clashes = useMemo(() => bookingClashes(data, data.cabinTypes, today), [data, today]);
  if (!clashes.length) return null;
  return (
    <Card role="alert" className="flex flex-col gap-4 p-4 ring-2 ring-error/40 sm:p-5">
      <CardHeader
        title="Posible sobreventa con Booking"
        subtitle={`Booking ocupó ${plural(clashes.length, "noche que ya tenía", "noches que ya tenían")} una reserva del panel o de la web. Revisa en el extranet si es una reserva nueva y mueve una de las dos antes de la llegada.`}
        icon={<WarningIcon size={16} />}
        accent="pink"
      />
      <ul className="divide-y divide-line">
        {clashes.map((c) => {
          const r = data.reservations.find((x) => x.code === c.code);
          const free = c.free.slice(0, 4).map((u) => cabinLabel(u.cabinTypeId, u.unit));
          return (
            <li key={`${c.stayId}:${c.code}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <div className="min-w-0">
                <p className="font-semibold text-ink">
                  {cabinLabel(c.cabinTypeId, c.unit)} · {fmtDate(c.from)} → {fmtDate(c.to)}
                </p>
                <p className="text-[13px] text-ink-muted">
                  {`Reserva ${c.code}${r ? ` de ${r.guest.fullName}` : ""} y una reserva de Booking. `}
                  {free.length
                    ? `Libres esas noches para reubicar: ${free.join(", ")}${c.free.length > free.length ? ` y ${c.free.length - free.length} más` : ""}.`
                    : "No hay otra cabaña libre esas noches donde quepa el grupo."}
                </p>
              </div>
              <Button size="sm" onClick={() => openReservation(c.code)}>
                Abrir la reserva
              </Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// Reservas que Booking aún no ha leído (las pide al servidor cada 5 minutos y cuando cambian las reservas).
function usePendingInBooking() {
  const { data } = useAdmin();
  const [list, setList] = useState<BookingPending[]>([]);
  const stamp = useMemo(() => data.reservations.map((r) => `${r.code}:${r.version ?? 0}:${r.status}`).join(","), [data.reservations]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      api.admin.channels
        .pending()
        .then((r) => alive && r.status === 200 && Array.isArray(r.data) && setList(r.data))
        .catch(() => {});
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [stamp]);
  return list;
}

function PendingCard() {
  const { data, today, cabinLabel, openReservation } = useAdmin();
  const pending = usePendingInBooking();
  const closedRaw = usePref(CLOSED_KEY, "{}");
  const closed = useMemo(() => {
    try {
      return JSON.parse(closedRaw) as Record<string, string>;
    } catch {
      return {};
    }
  }, [closedRaw]);
  const rows = pending
    .map((p) => ({ p, r: data.reservations.find((x) => x.code === p.code) }))
    .filter((x): x is { p: BookingPending; r: Reservation } => !!x.r && closed[x.p.code] !== x.p.changedAt && needsBookingClose(x.r, data.seasons, today))
    .sort((a, b) => a.r.checkIn.localeCompare(b.r.checkIn));
  if (!rows.length) return null;
  const markClosed = (p: BookingPending) => {
    const today7 = addDays(today, -7);
    // Se guardan solo las recientes: lo de hace más de una semana ya no hace falta recordarlo.
    const keep = Object.fromEntries(Object.entries(readClosed()).filter(([, at]) => at.slice(0, 10) >= today7));
    writePref(CLOSED_KEY, JSON.stringify({ ...keep, [p.code]: p.changedAt }));
  };
  return (
    <Card className="flex flex-col gap-4 p-4 sm:p-5">
      <CardHeader
        title="Booking aún no sabe de estas reservas"
        subtitle="Booking lee el calendario del panel cada cierto tiempo y todavía no ha visto estas reservas. Son para pronto o en temporada: ciérralas a mano en el calendario de Booking para que no las venda."
        icon={<BookingIcon size={16} />}
        accent="yellow"
        actions={<OpenBooking label="Calendario de Booking" />}
      />
      <ul className="divide-y divide-line">
        {rows.map(({ p, r }) => (
          <li key={r.code} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
            <button type="button" className="min-w-0 text-left" onClick={() => openReservation(r.code)}>
              <p className="font-semibold text-ink">
                {cabinLabel(r.cabinTypeId, r.unit)} · {fmtDate(r.checkIn)} → {fmtDate(r.checkOut)}
              </p>
              <p className="text-[13px] text-ink-muted">
                {`${r.guest.fullName} · ${r.code} · `}
                {p.bookingReadAt ? `Booking leyó el panel ${timeAgo(p.bookingReadAt)}` : "Booking aún no ha leído el calendario de esta cabaña"}
              </p>
            </button>
            <Button size="sm" onClick={() => markClosed(p)}>
              Ya la cerré
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// Al crear una reserva para pronto o en temporada: recordar cerrarla en Booking.
export function BookingCloseHint({ reservations }: { reservations: Reservation[] }) {
  const { data, today, cabinLabel } = useAdmin();
  const risky = reservations.filter((r) => needsBookingClose(r, data.seasons, today));
  if (!risky.length) return null;
  const which = risky.map((r) => cabinLabel(r.cabinTypeId, r.unit)).join(", ");
  return (
    <Callout tone="warning">
      <span className="flex flex-col items-start gap-2">
        <span>
          Booking puede tardar unas horas en ver esta reserva. Como es para pronto o en temporada, <strong>cierra {which}</strong> del{" "}
          {fmtDate(risky[0].checkIn)} al {fmtDate(addDays(risky[0].checkOut, -1))} en el calendario de Booking.
        </span>
        <OpenBooking />
      </span>
    </Callout>
  );
}
