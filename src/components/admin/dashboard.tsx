"use client";

// Inicio del panel: saludo con el resumen del día, indicadores principales, el negocio del mes (dinero generado, ticket,
// ingreso por noche, últimos 12 meses, canales y cabañas), movimiento de hoy (lista + detalle), pagos por completar; a la
// derecha, el mes, la agenda de hoy y las próximas llegadas. Las cifras de dinero del negocio solo las ve quien tiene el
// permiso de Finanzas (recepción ve lo que falta por cobrar, como antes, pero no lo generado).
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  BookingIcon,
  ArrowRightIcon,
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  FileTextIcon,
  GiftIcon,
  HomeIcon,
  LoginIcon,
  LogoutIcon,
  PawIcon,
  PlusIcon,
  RefreshIcon,
  WalletIcon,
  WhatsAppIcon,
} from "@/components/ui/icons";
import { StatusPill } from "@/components/ui/status-pill";
import { Combobox } from "@/components/ui/combobox";
import { awaitingDeposit, balanceDue, delta, paymentsOf, pendingOf, recordsByCode, valueOf } from "@/lib/admin-metrics";
import { can } from "@/lib/permissions";
import { BLOCKING_STATUSES, CHANNEL_NAME, bookingOnlyStays, busyBlocks, isFromBooking, staysWithoutData } from "@/lib/booking";
import { MONTHS, MS, addDays, cop, countdown, fmtDate, fmtFullDate, nightsBetween, parseISO, plural, waTo } from "@/lib/format";
import type { ChannelStay, Reservation } from "@/lib/types";
import { BookingStayDialog } from "@/components/admin/booking-stay";
import { useAdmin } from "@/components/admin/context";
import { PREF, usePref, writePref } from "@/components/admin/prefs";
import { displayName } from "@/components/admin/account";
import { Delta, MonthBars, PartsBar, RankBars, money } from "@/components/admin/board";
import { Count, useTweened } from "@/components/admin/motion";
import { useLabelTip, useTip } from "@/components/ui/floating";
import { NewReservationDialog } from "@/components/admin/new-reservation";
import { paths } from "@/components/admin/routes";
import { ARRIVING, DEPARTING, rowOf } from "@/components/admin/shared";
import {
  ACCENT,
  Badge,
  Button,
  CountBadge,
  Deco,
  EmptyState,
  IconButton,
  enter,
  ModalPresence,
  PageHeader,
  Segmented,
  buttonClass,
  iconButtonClass,
  type Accent,
  type DecoShape,
} from "@/components/admin/ui";

type Data = ReturnType<typeof useAdmin>["data"];

// Ocupación de una noche. Para que los días pasados digan cómo nos fue de verdad, cuenta también las estadías ya
// finalizadas y las noches de Booking que el calendario de Booking dejó de enviar después de pasar (Booking quita del iCal
// las estadías ya cumplidas; si la quitó antes de la noche, fue una cancelación y no cuenta).
const OCCUPYING = [...BLOCKING_STATUSES, "completed"];
const bogotaDay = (iso: string) => new Date(Date.parse(iso) - 5 * 3600e3).toISOString().slice(0, 10);
function occupancy(d: Data, date: string) {
  let busy = 0;
  let total = 0;
  for (const c of d.cabinTypes) {
    if (!c.activa && !d.reservations.some((r) => r.cabinTypeId === c.id)) continue;
    total += c.units;
    const set = new Set<number>();
    d.reservations.forEach((r) => r.cabinTypeId === c.id && OCCUPYING.includes(r.status) && r.checkIn <= date && date < r.checkOut && set.add(r.unit));
    busyBlocks(d).forEach((b) => b.cabinTypeId === c.id && b.from <= date && date <= b.to && set.add(b.unit));
    (d.channelStays ?? []).forEach(
      (s) =>
        s.cabinTypeId === c.id &&
        s.removedAt &&
        !s.echo &&
        !s.reservationCode &&
        s.checkIn <= date &&
        date < s.checkOut &&
        date < bogotaDay(s.removedAt) &&
        set.add(s.unit),
    );
    busy += set.size;
  }
  return { busy, total, pc: total ? Math.round((busy / total) * 100) : 0 };
}

const greeting = (now: number) => {
  const h = Number(new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", hour: "numeric", hourCycle: "h23" }).format(now));
  return h >= 5 && h < 12 ? "Buenos días" : h >= 12 && h < 19 ? "Buenas tardes" : "Buenas noches";
};

// Cómo saludar a quien entra: su primer nombre («Joab Giraldo» → «Joab»). Si la cuenta lleva el nombre de un negocio
// («La Vaca Fifí»), el nombre completo.
const ARTICLES = new Set(["el", "la", "los", "las", "un", "una"]);
const callName = (name: string) => {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return ARTICLES.has(first.toLowerCase()) ? name.trim() : first;
};

// "16:05" en la hora de Colombia.
const hhmm = (iso: string) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

// "a, b y c"
const listOf = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}` : (xs[0] ?? ""));

// Llegadas de la semana que se muestran en la lista; el resto se ve en el calendario.
const UPCOMING_MAX = 6;

export function Dashboard() {
  const { data, today, now, cabinLabel, reload } = useAdmin();
  const [creating, setCreating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const calTip = useLabelTip("Abrir el calendario");
  const R = data.reservations;
  const arr = R.filter((r) => r.checkIn === today && ARRIVING.includes(r.status));
  // Llegadas de Booking que aún no tienen los datos del huésped (solo el iCal): también llegan hoy.
  const bookingArr = bookingOnlyStays(data.channelStays ?? []).filter((s) => s.checkIn === today);
  const arrivals = arr.length + bookingArr.length;
  const dep = R.filter((r) => r.checkOut === today && DEPARTING.includes(r.status));
  const upcoming = R.filter((r) => r.checkIn > today && r.checkIn <= addDays(today, 7) && ARRIVING.includes(r.status)).sort((a, b) =>
    a.checkIn < b.checkIn ? -1 : 1,
  );
  // Pagos por completar: abonos (de reservas sin confirmar o confirmadas sin pagos, la llegada más cercana primero) y saldos
  // de huéspedes en estadía.
  const deadlineOf = (r: Reservation) => (r.status === "pending_deposit" ? r.depositDueAt : awaitingDeposit(r) ? r.checkIn : "");
  const pend = R.filter((r) => r.status === "pending_deposit" || awaitingDeposit(r) || balanceDue(r)).sort((a, b) => (deadlineOf(a) < deadlineOf(b) ? -1 : 1));

  const todo = [
    arrivals ? plural(arrivals, "llegada por recibir", "llegadas por recibir") : "",
    dep.length ? plural(dep.length, "salida por entregar", "salidas por entregar") : "",
    pend.length ? plural(pend.length, "pago por completar", "pagos por completar") : "",
  ].filter(Boolean);

  const refresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-x-8 gap-y-8 xl:grid-cols-[minmax(0,1fr)_336px] 2xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-7">
          <div {...enter(0)}>
            <PageHeader
              title={`${greeting(now)}, ${callName(displayName(data.me))}`}
              description={`${fmtFullDate(today)}. ${todo.length ? `Hoy tienes ${listOf(todo)}.` : "Hoy no hay llegadas, salidas ni pagos pendientes."}`}
              actions={
                <div className="flex gap-2 xl:hidden">
                  <Link href={paths.calendario()} className={buttonClass()}>
                    <CalendarIcon size={16} />
                    Calendario
                  </Link>
                  <Button variant="primary" data-tour="new-reservation" icon={<PlusIcon size={14} />} onClick={() => setCreating(true)}>
                    Nueva reserva
                  </Button>
                </div>
              }
            />
          </div>
          <Highlights arrivals={arrivals} dep={dep} pend={pend} />
          <Business />
          <div {...enter(5)}>
            <TodayBoard arr={arr} bookingArr={bookingArr} dep={dep} />
          </div>
          <div {...enter(6)}>
            <PendingList pend={pend} />
          </div>
        </div>

        <aside aria-label="Mes, agenda de hoy y próximas llegadas" className="flex min-w-0 flex-col gap-6">
          <div {...enter(1.5)}>
            <MiniCalendar />
          </div>
          <div {...enter(2.5, "pop")} className="flex items-center gap-2">
            <Button variant="primary" size="lg" data-tour="new-reservation" className="flex-1" icon={<PlusIcon size={15} />} onClick={() => setCreating(true)}>
              Nueva reserva
            </Button>
            <IconButton label="Actualizar los datos" variant="secondary" size="lg" data-gesture="refresh" onClick={refresh} disabled={refreshing}>
              <RefreshIcon size={18} className={refreshing ? "animate-spin-fast" : ""} />
            </IconButton>
            <Link href={paths.calendario()} aria-label="Abrir el calendario" data-gesture="calendar" {...calTip} className={iconButtonClass("secondary", "lg")}>
              <CalendarIcon size={18} />
            </Link>
          </div>
          <div {...enter(3.5)}>
            <Agenda arr={arr} dep={dep} pend={pend} />
          </div>
          <div {...enter(4.5)}>
            <ListSection
              id="d-up"
              title="Próximas llegadas"
              count={upcoming.length}
              empty="No hay llegadas en los próximos 7 días."
              icon={<CalendarIcon size={18} />}
              footer={
                upcoming.length > UPCOMING_MAX && (
                  <Link href={paths.calendario()} className="self-start text-[13px] font-semibold text-ink underline-offset-2 hover:underline">
                    {`Y ${upcoming.length - UPCOMING_MAX} más: ver el calendario`}
                  </Link>
                )
              }
            >
              {upcoming.slice(0, UPCOMING_MAX).map((r) => {
                const x = rowOf(r, cabinLabel);
                return (
                  <Row
                    key={r.code}
                    href={paths.reserva(r.code)}
                    icon={<CalendarIcon size={17} />}
                    accent="blue"
                    title={r.guest.fullName}
                    meta={`${x.cabin} · ${x.nights}`}
                    right={<Chip>{r.checkIn === addDays(today, 1) ? "Mañana" : fmtDate(r.checkIn)}</Chip>}
                  />
                );
              })}
            </ListSection>
          </div>
        </aside>
      </div>

      <ModalPresence>{creating && <NewReservationDialog draft={{}} onClose={() => setCreating(false)} />}</ModalPresence>
    </>
  );
}

/* ───────────── Piezas ───────────── */

// Etiqueta blanca de hora o fecha al final de una fila.
function Chip({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`flex-none rounded-ui bg-paper px-2.5 py-1 text-[12px] font-bold text-ink tabular-nums ${className}`}>{children}</span>;
}

// Cifra pequeña con su rótulo; la destacada lleva la línea debajo.
function Stat({ value, label, strong = false }: { value: ReactNode; label: string; strong?: boolean }) {
  return (
    <div className={`min-w-0 pb-1.5 ${strong ? "border-b-2 border-ink" : "border-b-2 border-transparent"}`}>
      <p className="text-[16px] leading-tight font-bold text-ink tabular-nums">{value}</p>
      <p className="mt-1 line-clamp-2 text-[10.5px] leading-tight font-semibold tracking-[.05em] text-ink/65 uppercase">{label}</p>
    </div>
  );
}

// Tarjeta pastel de los indicadores principales.
function Highlight({
  id,
  accent,
  shape,
  title,
  action,
  order,
  className = "",
  children,
}: {
  id: string;
  order: number;
  accent: Accent;
  shape: DecoShape;
  title: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      {...enter(order, "pop")}
      className={`relative isolate flex min-h-[200px] min-w-0 flex-col gap-4 overflow-hidden rounded-ui p-5 ${ACCENT[accent].bg} ${className}`}
    >
      <Deco accent={accent} shape={shape} className="-top-7 -right-7 size-[140px] rotate-[16deg]" />
      <div className="flex items-start justify-between gap-3">
        <h2 id={id} className="text-[17px] leading-tight font-semibold tracking-[-0.01em] text-ink">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

// Cuándo empiezan a moverse las cifras y gráficas de cada tarjeta: cuando la tarjeta ya entró (globals.css, «Entrada del
// panel»: 120 ms + turno × 70 ms) y un poco más.
const DATA_DELAY = { today: 440, occ: 500, pay: 550, week: 610 };
const pct = (n: number) => `${n} %`;

function Highlights({ arrivals, dep, pend }: { arrivals: number; dep: Reservation[]; pend: Reservation[] }) {
  const { data, today } = useAdmin();
  const tip = useTip();
  const tonight = occupancy(data, today);
  const inHouse = data.reservations.filter((r) => r.status === "checked_in").length;

  // Llegadas por día en las próximas dos semanas (barras); los días sin llegadas, punteados.
  const next = Array.from({ length: 14 }, (_, i) => {
    const day = addDays(today, i);
    const own = data.reservations.filter((r) => r.checkIn === day && ARRIVING.concat(["checked_in"]).includes(r.status)).length;
    return { day, n: own + bookingOnlyStays(data.channelStays ?? []).filter((s) => s.checkIn === day).length };
  });
  const maxN = Math.max(1, ...next.map((d) => d.n));
  // Las barras crecen desde la base una tras otra; si cambian los datos, suben o bajan a su nueva altura.
  const heights = useTweened(
    next.map((d) => (d.n ? 36 + (54 * d.n) / maxN : 36)),
    { delay: DATA_DELAY.today, duration: 800, stagger: 40 },
  );

  // Ocupación de dos semanas atrás a dos semanas adelante (línea), con hoy marcado.
  // Los días ya pasados no bajan: se queda la ocupación más alta que se vio de cada noche (guardada en este navegador),
  // aunque después se borre o se cancele algo. Pueden subir si aparece una estadía que faltaba.
  const historyRaw = usePref(PREF.occupancyHistory, "{}");
  const history = useMemo(() => {
    try {
      return JSON.parse(historyRaw) as Record<string, [number, number]>;
    } catch {
      return {};
    }
  }, [historyRaw]);
  const span = Array.from({ length: 29 }, (_, i) => {
    const day = addDays(today, i - 14);
    const o = occupancy(data, day);
    const kept = day < today ? history[day] : undefined;
    if (!kept || kept[0] <= o.busy) return { day, ...o };
    const total = Math.max(o.total, kept[1]);
    return { day, busy: kept[0], total, pc: total ? Math.round((kept[0] / total) * 100) : 0 };
  });
  // Guarda lo visto de las noches pasadas (y la de hoy, que mañana ya será pasada). Conserva 400 días.
  const toKeep = span
    .filter((d) => d.day <= today && d.busy > 0)
    .map((d) => `${d.day}:${d.busy}:${d.total}`)
    .join(",");
  useEffect(() => {
    if (!toKeep) return;
    const next: Record<string, [number, number]> = { ...history };
    let changed = false;
    for (const x of toKeep.split(",")) {
      const [day, busy, total] = x.split(":");
      if ((next[day]?.[0] ?? -1) < Number(busy)) {
        next[day] = [Number(busy), Number(total)];
        changed = true;
      }
    }
    const oldest = addDays(today, -400);
    for (const day of Object.keys(next))
      if (day < oldest) {
        delete next[day];
        changed = true;
      }
    if (changed) writePref(PREF.occupancyHistory, JSON.stringify(next));
  }, [toKeep, history, today]);
  const week = span.slice(14, 21);
  const avg7 = Math.round(week.reduce((s, d) => s + d.pc, 0) / week.length);
  const max30 = Math.max(...span.slice(14).map((d) => d.pc));

  const deposits = pend.filter((r) => !balanceDue(r));
  const balances = pend.filter((r) => balanceDue(r));
  const proofs = data.proofs.filter((p) => p.status === "pending").length;
  const toCollect = data.reservations.reduce((s, r) => s + pendingOf(r).total, 0);
  const depositSum = data.reservations.reduce((s, r) => s + pendingOf(r).deposit, 0);
  const balanceSum = data.reservations.reduce((s, r) => s + pendingOf(r).balance, 0);

  // Próximos 7 días: llegadas, salidas, noches libres y baños fuera de servicio hoy.
  const nextWeek = Array.from({ length: 7 }, (_, i) => addDays(today, i + 1));
  const weekArr = data.reservations.filter((r) => nextWeek.includes(r.checkIn) && ARRIVING.includes(r.status)).length;
  const weekDep = data.reservations.filter((r) => nextWeek.includes(r.checkOut) && DEPARTING.includes(r.status)).length;
  const freeNights = nextWeek.reduce((n, d) => {
    const o = occupancy(data, d);
    return n + Math.max(0, o.total - o.busy);
  }, 0);
  const bathAlerts = (data.bathrooms ?? []).filter(
    (b) => b.status !== "available" || (data.bathroomBlocks ?? []).some((k) => k.bathroomId === b.id && k.from <= today && today <= k.to),
  ).length;

  return (
    <div data-tour="pulse" className="flex flex-col gap-4 rounded-ui">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Highlight id="d-hl-today" order={1} accent="yellow" shape="sun" title="Hoy:">
          <div className="grid grid-cols-3 gap-3 pr-10">
            <Stat value={<Count value={arrivals} delay={DATA_DELAY.today} />} label="Llegan" strong />
            <Stat value={<Count value={dep.length} delay={DATA_DELAY.today} />} label="Salen" />
            <Stat value={<Count value={inHouse} delay={DATA_DELAY.today} />} label="En estadía" />
          </div>
          <div className="mt-auto">
            <ol aria-label="Llegadas de los próximos 14 días" className="flex h-[88px] items-end gap-[5px]">
              {next.map((d, i) => (
                <li
                  key={d.day}
                  aria-label={`${fmtDate(d.day)}: ${plural(d.n, "llegada", "llegadas")}`}
                  {...tip(
                    () => (
                      <span>
                        <strong>{i === 0 ? "Hoy" : fmtDate(d.day)}</strong> · {plural(d.n, "llegada", "llegadas")}
                      </span>
                    ),
                    { anchor: (el) => el.firstElementChild?.firstElementChild as HTMLElement | null },
                  )}
                  className="flex h-full flex-1 items-end justify-center"
                >
                  <span
                    aria-hidden="true"
                    className={`relative block w-full max-w-[11px] rounded-full ${d.n ? "bg-ink" : "border-[1.5px] border-dashed border-ink/45"}`}
                    style={{ height: `${heights[i]}%` }}
                  >
                    {/* Un poco arriba de la barra: de aquí sale el tooltip. */}
                    <span className="absolute -top-2.5 left-1/2 size-0" />
                  </span>
                </li>
              ))}
            </ol>
            <div aria-hidden="true" className="mt-2 flex justify-between text-[11px] font-semibold text-ink/70">
              <span>Hoy</span>
              <span>{fmtDate(next[next.length - 1].day)}</span>
            </div>
          </div>
        </Highlight>

        <Highlight id="d-hl-occ" order={1.8} accent="pink" shape="cabin" title="Ocupación:">
          <div className="grid grid-cols-3 gap-3 pr-10 sm:max-w-[360px]">
            <Stat value={<Count value={tonight.pc} format={pct} delay={DATA_DELAY.occ} />} label={`Esta noche (${tonight.busy} de ${tonight.total})`} strong />
            <Stat value={<Count value={avg7} format={pct} delay={DATA_DELAY.occ} />} label="Promedio 7 días" />
            <Stat value={<Count value={max30} format={pct} delay={DATA_DELAY.occ} />} label="Máximo 15 días" />
          </div>
          <OccupancyLine span={span} />
        </Highlight>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Highlight
          id="d-hl-pay"
          order={2.6}
          accent="green"
          shape="coin"
          title="Por cobrar:"
          action={
            <Link
              href={paths.pagos({ vista: "por-cobrar" })}
              className="rounded-ui bg-paper/70 px-3 py-1 text-[12.5px] font-semibold text-ink transition-colors hover:bg-paper"
            >
              Ver pagos
            </Link>
          }
          className="min-h-[164px]"
        >
          <p className="text-[clamp(1.6rem,2.6vw,2.1rem)] leading-none font-bold tracking-[-0.03em] text-ink tabular-nums">
            <Count value={toCollect} format={cop} delay={DATA_DELAY.pay} />
          </p>
          <div className="pr-8">
            <PartsBar
              label="Por cobrar"
              parts={[
                { key: "deposit", label: "Abonos", value: depositSum, color: "var(--color-ink)" },
                { key: "balance", label: "Saldos", value: balanceSum, color: "var(--color-green-deep)" },
              ]}
            />
          </div>
          <div className="mt-auto grid grid-cols-3 gap-3 sm:max-w-[420px]">
            <Stat value={<Count value={deposits.length} delay={DATA_DELAY.pay} />} label="Abonos" />
            <Stat value={<Count value={balances.length} delay={DATA_DELAY.pay} />} label="Saldos" />
            <Stat value={<Count value={proofs} delay={DATA_DELAY.pay} />} label="Comprobantes" />
          </div>
        </Highlight>

        <Highlight
          id="d-hl-week"
          order={3.4}
          accent="blue"
          shape="calendar"
          title="Próximos 7 días:"
          action={
            <Link href={paths.calendario()} className="rounded-ui bg-paper/70 px-3 py-1 text-[12.5px] font-semibold text-ink transition-colors hover:bg-paper">
              Calendario
            </Link>
          }
          className="min-h-[164px]"
        >
          <p className="text-[clamp(1.6rem,2.6vw,2.1rem)] leading-none font-bold tracking-[-0.03em] text-ink tabular-nums">
            <Count value={weekArr} format={(n) => plural(n, "llegada", "llegadas")} delay={DATA_DELAY.week} />
          </p>
          <div className="mt-auto grid grid-cols-3 gap-3 pr-8">
            <Stat value={<Count value={weekDep} delay={DATA_DELAY.week} />} label="Salidas" />
            <Stat value={<Count value={freeNights} delay={DATA_DELAY.week} />} label="Noches libres" />
            <Stat value={<Count value={bathAlerts} delay={DATA_DELAY.week} />} label="Baños con aviso" />
          </div>
        </Highlight>
      </div>
    </div>
  );
}

/* ───────────── El negocio este mes ───────────── */

// Reservas concretadas (el abono se pagó).
const SECURED_ST = ["confirmed", "rescheduled", "checked_in", "completed"];

// Primer día del mes `n` meses antes o después del de `day` ("2026-11-18", -1 → "2026-10-01") y su último día.
const monthStart = (day: string, n = 0) => {
  const d = parseISO(day);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)).toISOString().slice(0, 10);
};
const monthEnd = (first: string) => addDays(monthStart(first, 1), -1);

// Canal de cada reserva: el sitio web, el panel (teléfono, WhatsApp, recepción), Booking (correo de Ayenda o calendario)
// u otra importación.
const CHANNELS = [
  { key: "web", label: "Sitio web", color: "var(--color-ink)" },
  { key: "panel", label: "Panel", color: "var(--color-pink-deep)" },
  { key: "booking", label: "Booking", color: "var(--color-blue-deep)" },
  { key: "otros", label: "Otros", color: "var(--color-green-deep)" },
] as const;
const channelOf = (r: Reservation) => (isFromBooking(r) ? "booking" : r.source === "panel" ? "panel" : r.source === "import" ? "otros" : "web");

// Dinero generado (lo cobrado este mes contra el mismo tramo del mes anterior, el año, ticket promedio, ingreso por noche
// y los últimos 12 meses), de dónde llegan las estadías del mes y qué cabaña genera más. Sin el permiso de Finanzas,
// solo lo que no es dinero: canales y noches por cabaña.
function Business() {
  const { data, today } = useAdmin();
  const money$ = can(data.me.role, "finance");
  const m = useMemo(() => {
    const records = recordsByCode(data.payments);
    const pays = data.reservations.flatMap((r) => paymentsOf(r, records.get(r.code)));
    const sum = (from: string, to: string) => pays.reduce((s, p) => (p.date >= from && p.date <= to ? s + p.amount : s), 0);
    const first = monthStart(today);
    const last = monthEnd(first);
    const prevFirst = monthStart(today, -1);
    const day = parseISO(today).getUTCDate();
    const prevTo = addDays(prevFirst, day - 1) > monthEnd(prevFirst) ? monthEnd(prevFirst) : addDays(prevFirst, day - 1);
    const mtd = sum(first, today);
    const months = Array.from({ length: 12 }, (_, i) => {
      const f = monthStart(today, i - 11);
      const d = parseISO(f);
      return { key: f, label: MS[d.getUTCMonth()], full: `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`, value: sum(f, monthEnd(f)) };
    });
    // Estadías que llegan este mes ya concretadas: valor, noches y reservas (ticket e ingreso por noche).
    const secured = data.reservations.filter((r) => SECURED_ST.includes(r.status) && r.checkIn >= first && r.checkIn <= last);
    const nights = secured.reduce((n, r) => n + nightsBetween(r.checkIn, r.checkOut), 0);
    const value = secured.reduce((s, r) => s + valueOf(r), 0);
    // Canales: las estadías del mes concretadas o esperando el abono.
    const stays = data.reservations.filter((r) => r.checkIn >= first && r.checkIn <= last && (SECURED_ST.includes(r.status) || r.status === "pending_deposit"));
    const channels = CHANNELS.map((c) => ({ ...c, value: stays.filter((r) => channelOf(r) === c.key).length })).filter((c) => c.value > 0 || c.key !== "otros");
    const byCabin = data.cabinTypes
      .map((c) => {
        const own = data.reservations.filter((r) => r.cabinTypeId === c.id);
        return {
          key: c.id,
          label: c.nombre,
          value: own.flatMap((r) => paymentsOf(r, records.get(r.code))).reduce((s, p) => (p.date >= first && p.date <= today ? s + p.amount : s), 0),
          nights: own
            .filter((r) => SECURED_ST.includes(r.status) && r.checkIn >= first && r.checkIn <= last)
            .reduce((n, r) => n + nightsBetween(r.checkIn, r.checkOut), 0),
        };
      })
      .filter((c) => c.value > 0 || c.nights > 0 || data.cabinTypes.find((x) => x.id === c.key)?.activa);
    return {
      mtd,
      change: delta(mtd, sum(prevFirst, prevTo)),
      ytd: sum(`${today.slice(0, 4)}-01-01`, today),
      months,
      nights,
      ticket: secured.length ? Math.round(value / secured.length) : 0,
      adr: nights ? Math.round(value / nights) : 0,
      monthLabel: MONTHS[parseISO(first).getUTCMonth()],
      stays: stays.length,
      channels,
      byCabin,
    };
  }, [data, today]);

  const cabins = money$
    ? [...m.byCabin].sort((a, b) => b.value - a.value).map((c) => ({ key: c.key, label: c.label, value: c.value }))
    : [...m.byCabin].sort((a, b) => b.nights - a.nights).map((c) => ({ key: c.key, label: c.label, value: c.nights }));

  return (
    <div className="flex flex-col gap-4">
      {money$ && (
        <Highlight
          id="d-hl-money"
          order={4}
          accent="yellow"
          shape="coin"
          title={`Dinero generado en ${m.monthLabel}:`}
          action={
            <Link href={paths.finanzas()} className="rounded-ui bg-paper/70 px-3 py-1 text-[12.5px] font-semibold text-ink transition-colors hover:bg-paper">
              Finanzas
            </Link>
          }
        >
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              <div>
                <p className="text-[clamp(1.9rem,3.2vw,2.6rem)] leading-none font-bold tracking-[-0.035em] text-ink tabular-nums">
                  <Count value={m.mtd} format={cop} delay={DATA_DELAY.week} />
                </p>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-ink/65">
                  <Delta value={m.change} against="el mismo tramo del mes anterior" />
                  {m.change !== null && "vs. el mismo tramo del mes anterior"}
                </p>
              </div>
              <div className="mt-auto grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
                <Stat value={<Count value={m.ytd} format={money} delay={DATA_DELAY.week} />} label={`En ${today.slice(0, 4)}`} strong />
                <Stat value={<Count value={m.ticket} format={money} delay={DATA_DELAY.week} />} label="Ticket promedio" />
                <Stat value={<Count value={m.adr} format={money} delay={DATA_DELAY.week} />} label="Ingreso por noche" />
                <Stat value={<Count value={m.nights} delay={DATA_DELAY.week} />} label="Noches vendidas" />
              </div>
            </div>
            <div className="flex min-w-0 flex-col justify-end gap-1.5 pr-2">
              <p className="text-[10.5px] font-semibold tracking-[.05em] text-ink/65 uppercase">Últimos 12 meses</p>
              <MonthBars items={m.months} label="Dinero cobrado en los últimos 12 meses" delay={DATA_DELAY.week + 120} />
            </div>
          </div>
        </Highlight>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Highlight id="d-hl-src" order={4.6} accent="blue" shape="burst" title="Reservas del mes por canal:" className="min-h-[164px]">
          <p className="text-[clamp(1.6rem,2.6vw,2.1rem)] leading-none font-bold tracking-[-0.03em] text-ink tabular-nums">
            <Count value={m.stays} format={(n) => plural(n, "estadía", "estadías")} delay={DATA_DELAY.week} />
          </p>
          <div className="mt-auto pr-6">
            {m.stays ? (
              <PartsBar label="Estadías del mes por canal" parts={m.channels.map((c) => ({ ...c }))} format={(n) => String(n)} />
            ) : (
              <p className="text-[13px] font-medium text-ink/70">Aún no hay estadías este mes.</p>
            )}
          </div>
        </Highlight>
        <Highlight
          id="d-hl-cab"
          order={5}
          accent="pink"
          shape="cabin"
          title={money$ ? "Cobrado por cabaña este mes:" : "Noches por cabaña este mes:"}
          className="min-h-[164px]"
        >
          <div className="pr-8">
            {cabins.some((c) => c.value) ? (
              <RankBars items={cabins.slice(0, 5)} format={money$ ? money : (n) => plural(n, "noche", "noches")} delay={DATA_DELAY.week + 200} />
            ) : (
              <p className="text-[13px] font-medium text-ink/70">{money$ ? "Aún no hay pagos este mes." : "Aún no hay noches vendidas este mes."}</p>
            )}
          </div>
        </Highlight>
      </div>
    </div>
  );
}

// Curva suave (Catmull-Rom → Bézier) por los puntos.
function smooth(pts: [number, number][]) {
  let d = `M${pts[0][0]},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const [p1, p2] = [pts[i], pts[i + 1]];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0]},${p2[1].toFixed(1)}`;
  }
  return d;
}

// Ocupación diaria (la línea se aclara hacia adelante) con la marca de hoy, como en un monitor.
function OccupancyLine({ span }: { span: { day: string; pc: number; busy: number; total: number }[] }) {
  const tip = useTip();
  const mid = Math.floor(span.length / 2);
  const W = 280;
  const step = W / (span.length - 1);
  const y = (pc: number) => 88 - pc * 0.76;
  // La línea sale de la base y sube o baja hasta la ocupación de cada día; si cambia, se mueve suave a la nueva forma.
  const pcs = useTweened(
    span.map((d) => d.pc),
    { delay: DATA_DELAY.occ, duration: 1200, stagger: 12 },
  );
  const pts = pcs.map((pc, i) => [i * step, y(pc)] as [number, number]);
  const ticks = [0, 7, mid, mid + 7, span.length - 1];
  return (
    <figure className="mt-auto" aria-label={`Ocupación diaria: hoy ${span[mid].pc} %`}>
      <div className="relative h-[104px]">
        <svg viewBox={`0 0 ${W} 100`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
          <path d={smooth(pts.slice(0, mid + 1))} fill="none" stroke="var(--color-ink)" strokeWidth={1.75} vectorEffect="non-scaling-stroke" />
          <path d={smooth(pts.slice(mid))} fill="none" stroke="var(--color-ink)" strokeOpacity={0.4} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        </svg>
        {/* Marca de hoy: punto y línea punteada hasta el eje. */}
        <span
          aria-hidden="true"
          className="absolute bottom-0 w-0 border-l-[1.5px] border-dashed border-ink/55"
          style={{ left: "50%", top: `${y(pcs[mid])}%` }}
        />
        <span
          aria-hidden="true"
          className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-[3px] ring-pink"
          style={{ left: "50%", top: `${y(pcs[mid])}%` }}
        />
        {/* Zonas invisibles por día para el detalle al pasar el mouse. */}
        <ol aria-hidden="true" className="absolute inset-0 flex">
          {span.map((d, i) => (
            <li
              key={d.day}
              className="h-full flex-1"
              {...tip(
                () => (
                  <span>
                    <strong>{fmtDate(d.day)}</strong> · {d.pc} % · {d.busy} de {d.total} cabañas
                  </span>
                ),
                { anchor: (el) => el.firstElementChild as HTMLElement | null },
              )}
            >
              {/* Un poco arriba del punto de ese día en la línea: el tooltip sale de aquí y no de lo alto de la zona. */}
              <span className="absolute size-0" style={{ left: `${(i / (span.length - 1)) * 100}%`, top: `calc(${y(pcs[i])}% - 10px)` }} />
            </li>
          ))}
        </ol>
      </div>
      <div aria-hidden="true" className="mt-2 grid grid-cols-5 text-[11px] font-semibold text-ink/70">
        {ticks.map((t, i) => (
          <span key={t} className={`${i === 0 ? "text-left" : i === ticks.length - 1 ? "text-right" : "text-center"} ${t === mid ? "font-bold text-ink" : ""}`}>
            {t === mid ? "Hoy" : fmtDate(span[t].day)}
          </span>
        ))}
      </div>
    </figure>
  );
}

/* ───────────── Listas ───────────── */

function ListSection({
  id,
  title,
  count,
  empty,
  icon,
  actions,
  footer,
  children,
}: {
  id: string;
  title: string;
  count: number;
  empty: string;
  icon: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-3">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id={id} className="flex items-center gap-2 text-[18px] leading-tight font-semibold tracking-[-0.015em] text-ink">
          {title} <CountBadge n={count} />
        </h2>
        {actions}
      </div>
      {count ? <ul className="flex flex-col gap-2">{children}</ul> : <EmptyState compact icon={icon} title={empty} />}
      {footer}
    </section>
  );
}

// Fila de las listas del inicio: icono en círculo de color, nombre, detalle y una etiqueta al final.
function Row({
  href,
  onClick,
  selected = false,
  icon,
  accent,
  title,
  meta,
  right,
}: {
  href?: string;
  onClick?: () => void;
  selected?: boolean;
  icon: ReactNode;
  accent: Accent;
  title: string;
  meta: string;
  right?: ReactNode;
}) {
  const cls = `group flex w-full min-w-0 items-center gap-3 rounded-ui py-2.5 pr-3 pl-2.5 text-left transition-colors duration-150 ${selected ? "bg-pink" : "bg-panel hover:bg-line/80"}`;
  const body = (
    <>
      <span aria-hidden="true" className={`grid size-10 flex-none place-items-center rounded-full text-ink ${selected ? "bg-paper/70" : ACCENT[accent].bg}`}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] leading-snug font-semibold text-ink">{title}</span>
        <span className={`block truncate text-[12.5px] leading-snug ${selected ? "text-ink/75" : "text-ink-muted"}`}>{meta}</span>
      </span>
      {right}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className={cls}>
          {body}
          <ChevronRightIcon size={15} className="flex-none text-ink-subtle transition-transform duration-150 motion-safe:group-hover:translate-x-0.5" />
        </Link>
      ) : (
        <button type="button" onClick={onClick} aria-pressed={selected} className={cls}>
          {body}
        </button>
      )}
    </li>
  );
}

type Move = { r: Reservation; kind: "llegada" | "salida" | "estadia"; time: string };
type MoveFilter = "todo" | "llegada" | "salida" | "estadia";
const MOVE_META: Record<Move["kind"], { label: string; accent: Accent; icon: ReactNode }> = {
  llegada: { label: "Llegada", accent: "pink", icon: <LoginIcon size={17} /> },
  salida: { label: "Salida", accent: "blue", icon: <LogoutIcon size={17} /> },
  estadia: { label: "En estadía", accent: "green", icon: <HomeIcon size={17} /> },
};

// Quién llega, quién sale y quién está alojado hoy, con el detalle de la reserva elegida al lado.
function TodayBoard({ arr, bookingArr, dep }: { arr: Reservation[]; bookingArr: ChannelStay[]; dep: Reservation[] }) {
  const { data, today, cabinLabel } = useAdmin();
  const s = data.site.settings;
  const [filter, setFilter] = useState<MoveFilter>("todo");
  const [picked, setPicked] = useState<string | null>(null);
  const [stay, setStay] = useState<ChannelStay | null>(null);
  const showBooking = filter === "todo" || filter === "llegada";
  const staying = data.reservations.filter((r) => r.status === "checked_in" && r.checkIn < today && r.checkOut > today);
  const moves: Move[] = [
    ...arr.map((r) => ({ r, kind: "llegada" as const, time: r.estimatedArrival || s.checkInStart })),
    ...dep.map((r) => ({ r, kind: "salida" as const, time: s.checkOutTime })),
    ...staying.map((r) => ({ r, kind: "estadia" as const, time: "" })),
  ].sort((a, b) => ((a.time || "99") < (b.time || "99") ? -1 : 1));
  const list = moves.filter((m) => filter === "todo" || m.kind === filter);
  const sel = list.find((m) => `${m.kind}:${m.r.code}` === picked) ?? list[0];
  const count = (k: Move["kind"]) => moves.filter((m) => m.kind === k).length + (k === "llegada" ? bookingArr.length : 0);

  return (
    <section aria-labelledby="d-moves" className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id="d-moves" className="flex items-center gap-2 text-[18px] leading-tight font-semibold tracking-[-0.015em] text-ink">
          Movimiento de hoy <CountBadge n={moves.length + bookingArr.length} />
        </h2>
        <Segmented
          label="Mostrar"
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "todo", label: "Todo" },
            { value: "llegada", label: "Llegadas", count: count("llegada") },
            { value: "salida", label: "Salidas", count: count("salida") },
            { value: "estadia", label: "En estadía", count: count("estadia") },
          ]}
        />
      </div>
      <ModalPresence>{stay && <BookingStayDialog stay={stay} onClose={() => setStay(null)} />}</ModalPresence>
      {list.length || (showBooking && bookingArr.length) ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1fr)]">
          <ul className="flex min-w-0 flex-col gap-2">
            {/* Llegadas de Booking sin datos del huésped: al abrirlas se completan. */}
            {showBooking &&
              bookingArr.map((b) => (
                <Row
                  key={`booking:${b.id}`}
                  onClick={() => setStay(b)}
                  icon={<BookingIcon size={17} />}
                  accent="blue"
                  title={CHANNEL_NAME}
                  meta={`Llegada · ${cabinLabel(b.cabinTypeId, b.unit)} · sin datos del huésped`}
                  right={<Chip>Completar</Chip>}
                />
              ))}
            {list.map((m) => {
              const meta = MOVE_META[m.kind];
              return (
                <Row
                  key={`${m.kind}:${m.r.code}`}
                  onClick={() => setPicked(`${m.kind}:${m.r.code}`)}
                  selected={sel === m}
                  icon={meta.icon}
                  accent={meta.accent}
                  title={m.r.guest.fullName}
                  meta={`${meta.label} · ${cabinLabel(m.r.cabinTypeId, m.r.unit)}`}
                  right={<Chip>{m.time || `Sale ${fmtDate(m.r.checkOut)}`}</Chip>}
                />
              );
            })}
          </ul>
          {sel ? (
            <MoveDetail m={sel} />
          ) : (
            <p className="rounded-ui bg-panel p-5 text-[13px] text-ink-muted">
              Las reservas de Booking llegan sin los datos del huésped: ábrelas para completarlos desde el extranet.
            </p>
          )}
        </div>
      ) : (
        <EmptyState
          compact
          icon={<LoginIcon size={18} />}
          title={filter === "todo" ? "Hoy no hay llegadas, salidas ni huéspedes en estadía." : "Nada en este filtro hoy."}
        />
      )}
    </section>
  );
}

// Detalle de la reserva elegida en «Movimiento de hoy».
function MoveDetail({ m }: { m: Move }) {
  const { cabinLabel } = useAdmin();
  const r = m.r;
  const due = pendingOf(r).total;
  const people = r.adults + r.children;
  const rows: { k: string; v: ReactNode }[] = [
    { k: "Estadía", v: `${fmtDate(r.checkIn)} → ${fmtDate(r.checkOut)} · ${plural(nightsBetween(r.checkIn, r.checkOut), "noche", "noches")}` },
    { k: "Huéspedes", v: `${plural(people, "persona", "personas")}${r.children ? ` (${plural(r.children, "niño", "niños")})` : ""}` },
    { k: "Llegada", v: r.estimatedArrival ? `Hacia las ${r.estimatedArrival}` : "Sin hora estimada" },
    { k: "Pagos", v: `${cop(r.paid)} de ${cop(r.quote.total)}${due ? ` · faltan ${cop(due)}` : " · al día"}` },
  ];
  if (r.specialRequests) rows.push({ k: "Solicitudes", v: r.specialRequests });
  return (
    <article aria-labelledby="d-move-title" className="flex min-w-0 flex-col gap-4 rounded-ui bg-pink p-5 motion-safe:animate-fade-in">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="d-move-title" className="truncate text-[16px] font-bold text-ink">
            <Link href={paths.reserva(r.code)} className="underline decoration-ink/40 underline-offset-[3px] hover:decoration-ink">
              {r.guest.fullName}
            </Link>
          </h3>
          <p className="mt-0.5 truncate text-[12.5px] font-medium text-ink/75">{cabinLabel(r.cabinTypeId, r.unit)}</p>
        </div>
        <span className="flex-none rounded-ui bg-paper px-2.5 py-1 text-[11.5px] font-bold tracking-[.04em] text-ink tabular-nums">{r.code}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <StatusPill status={r.status} size="sm" className="ring-1 ring-ink/10" />
        {r.pet?.hasPet && (
          <span className="inline-flex items-center gap-1 rounded-ui bg-pink-deep/60 px-2.5 py-0.5 text-[12px] font-semibold text-ink">
            <PawIcon size={13} /> Mascota
          </span>
        )}
        {r.decoration?.requested && (
          <span className="inline-flex items-center gap-1 rounded-ui bg-pink-deep/60 px-2.5 py-0.5 text-[12px] font-semibold text-ink">
            <GiftIcon size={13} /> Decoración
          </span>
        )}
        {due > 0 && <span className="rounded-ui bg-pink-deep/60 px-2.5 py-0.5 text-[12px] font-semibold text-ink">{`Saldo ${cop(due)}`}</span>}
      </div>
      <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-[13px]">
        {rows.map((x) => (
          <div key={x.k} className="contents">
            <dt className="text-ink/65">{x.k}</dt>
            <dd className="font-medium break-words text-ink">{x.v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-auto flex flex-wrap gap-2">
        <Link href={paths.reserva(r.code)} className={buttonClass("primary", "sm")}>
          Ver la reserva
          <ArrowRightIcon size={14} />
        </Link>
        {r.guest.phone && (
          <a href={waTo(r.guest.phone)} target="_blank" rel="noopener" className={buttonClass("ghost", "sm", "bg-paper/60 hover:not-disabled:bg-paper")}>
            <WhatsAppIcon size={15} />
            WhatsApp
          </a>
        )}
      </div>
    </article>
  );
}

function PendingList({ pend }: { pend: Reservation[] }) {
  const { data, now, cabinLabel } = useAdmin();
  const proofFor = (code: string) => data.proofs.find((p) => p.reservationCode === code && p.status === "pending");
  return (
    <ListSection
      id="d-pend"
      title="Pagos por completar"
      count={pend.length}
      empty="No hay abonos ni saldos pendientes."
      icon={<WalletIcon size={18} />}
      actions={
        <Link
          href={paths.pagos({ vista: "por-cobrar" })}
          className="text-[13px] font-semibold text-ink-muted underline-offset-2 hover:text-ink hover:underline"
        >
          Ver todos
        </Link>
      }
    >
      {pend.slice(0, 6).map((r) => {
        const x = rowOf(r, cabinLabel);
        const bd = balanceDue(r);
        const deadline = r.status === "pending_deposit" ? r.depositDueAt : "";
        const minutes = deadline ? (Date.parse(deadline) - now) / 6e4 : 0;
        const proof = proofFor(r.code);
        return (
          <Row
            key={r.code}
            href={paths.reserva(r.code)}
            icon={proof ? <FileTextIcon size={17} /> : <WalletIcon size={17} />}
            accent={bd ? "green" : "yellow"}
            title={r.guest.fullName}
            meta={bd ? `Saldo ${cop(bd.amount)} · en estadía` : `Abono ${x.deposit} · llega ${fmtDate(r.checkIn)}`}
            right={
              proof ? (
                <Badge tone="info" icon={<FileTextIcon size={12} />}>
                  Comprobante
                </Badge>
              ) : bd ? (
                <Chip>{cop(bd.amount)}</Chip>
              ) : !deadline ? (
                <Chip>{x.deposit}</Chip>
              ) : (
                <span
                  className={`inline-flex flex-none items-center gap-1 rounded-ui px-2.5 py-1 text-[12px] font-bold tabular-nums ${minutes < 10 ? "bg-error-soft text-error" : "bg-paper text-ink"}`}
                >
                  <ClockIcon size={13} />
                  <span className="sr-only">La retención vence en </span>
                  {countdown(deadline)}
                </span>
              )
            }
          />
        );
      })}
    </ListSection>
  );
}

/* ───────────── Mes ───────────── */

const WEEKDAYS = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];

// Mes con las llegadas marcadas: un día abre el calendario en ese día.
function MiniCalendar() {
  const { data, today } = useAdmin();
  const [month, setMonth] = useState(today.slice(0, 7) + "-01");
  const todayTip = useLabelTip("Volver al mes actual");
  const first = parseISO(month);
  const lead = (first.getUTCDay() + 6) % 7;
  const start = addDays(month, -lead);
  const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const weeks = Math.ceil((lead + daysInMonth) / 7);
  const shift = (n: number) => {
    const d = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + n, 1));
    setMonth(d.toISOString().slice(0, 10));
  };
  // Llegadas de cada día, separando las de Booking: las reservas creadas desde Booking y las noches que aún no tienen datos.
  const arrivals = new Map<string, { own: number; booking: number }>();
  const add = (day: string, kind: "own" | "booking") => {
    const a = arrivals.get(day) ?? { own: 0, booking: 0 };
    arrivals.set(day, { ...a, [kind]: a[kind] + 1 });
  };
  data.reservations.forEach((r) => ARRIVING.concat(["checked_in", "completed"]).includes(r.status) && add(r.checkIn, isFromBooking(r) ? "booking" : "own"));
  staysWithoutData(data.channelStays ?? [], today).forEach((s) => add(s.checkIn, "booking"));
  const label = `${MONTHS[first.getUTCMonth()]} ${first.getUTCFullYear()}`;

  return (
    <section aria-label={`Calendario de ${label}`} className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <IconButton label="Mes anterior" size="sm" onClick={() => shift(-1)}>
          <ChevronLeftIcon size={18} />
        </IconButton>
        <button
          type="button"
          onClick={() => setMonth(today.slice(0, 7) + "-01")}
          {...todayTip}
          className="rounded-ui bg-sidebar px-3.5 py-1 text-[13px] font-semibold text-white first-letter:uppercase"
        >
          {label}
        </button>
        <IconButton label="Mes siguiente" size="sm" onClick={() => shift(1)}>
          <ChevronRightIcon size={18} />
        </IconButton>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {WEEKDAYS.map((w) => (
          <span key={w} aria-hidden="true" className="mx-auto mb-1 rounded-ui bg-panel px-1.5 py-0.5 text-[11px] font-semibold text-ink-muted">
            {w}
          </span>
        ))}
        {Array.from({ length: weeks }, (_, w) => {
          const weekStart = addDays(start, w * 7);
          return Array.from({ length: 7 }, (_, i) => {
            const day = addDays(weekStart, i);
            const inMonth = day.slice(0, 7) === month.slice(0, 7);
            const { own, booking } = arrivals.get(day) ?? { own: 0, booking: 0 };
            const n = own + booking;
            const isToday = day === today;
            return (
              <Link
                key={day}
                href={paths.calendario({ vista: "dia", fecha: day })}
                aria-label={`${fmtDate(day)}${n ? `: ${plural(n, "llegada", "llegadas")}${booking ? `, ${booking} de Booking` : ""}` : ""}`}
                className={`relative mx-auto grid size-9 place-items-center rounded-full text-[13px] tabular-nums transition-colors ${
                  isToday
                    ? "bg-sidebar font-bold text-white"
                    : inMonth
                      ? day < today
                        ? "text-ink-subtle hover:bg-panel"
                        : "text-ink hover:bg-panel"
                      : "text-ink-subtle/50 hover:bg-panel"
                }`}
              >
                {parseISO(day).getUTCDate()}
                {n > 0 && (
                  <span aria-hidden="true" className="absolute bottom-[3px] flex gap-0.5">
                    {own > 0 && <span className={`size-1.5 rounded-full ${isToday ? "bg-paper" : "bg-ink"}`} />}
                    {booking > 0 && <span className="size-1.5 rounded-full bg-blue" />}
                  </span>
                )}
              </Link>
            );
          });
        })}
      </div>
      <p aria-hidden="true" className="flex items-center justify-center gap-4 text-[11.5px] font-medium text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-ink" />
          Reservas
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-blue" />
          Booking
        </span>
      </p>
    </section>
  );
}

/* ───────────── Agenda de hoy ───────────── */

type AgendaItem = {
  key: string;
  time: string;
  r: Reservation;
  title: string;
  meta: string;
  accent: Accent;
  icon: ReactNode;
  kind: "llegada" | "salida" | "plazo";
};
type AgendaFilter = "todo" | AgendaItem["kind"];

// Lo que pasa hoy, en orden de hora, con la hora actual marcada; lo que ya pasó se atenúa.
function Agenda({ arr, dep, pend }: { arr: Reservation[]; dep: Reservation[]; pend: Reservation[] }) {
  const { data, today, now, cabinLabel } = useAdmin();
  const s = data.site.settings;
  const [filter, setFilter] = useState<AgendaFilter>("todo");
  const nowTime = hhmm(new Date(now).toISOString());
  const items: AgendaItem[] = [
    ...arr.map((r) => ({
      key: `a${r.code}`,
      time: r.estimatedArrival || s.checkInStart,
      r,
      title: r.guest.fullName,
      meta: `Llegada · ${cabinLabel(r.cabinTypeId, r.unit)}`,
      accent: "pink" as const,
      icon: <LoginIcon size={16} />,
      kind: "llegada" as const,
    })),
    ...dep.map((r) => ({
      key: `s${r.code}`,
      time: s.checkOutTime,
      r,
      title: r.guest.fullName,
      meta: `Salida · ${cabinLabel(r.cabinTypeId, r.unit)}`,
      accent: "blue" as const,
      icon: <LogoutIcon size={16} />,
      kind: "salida" as const,
    })),
    ...pend
      .filter(
        (r) => r.status === "pending_deposit" && r.depositDueAt.slice(0, 10) <= today && Date.parse(r.depositDueAt) < Date.parse(`${today}T23:59:59-05:00`),
      )
      .map((r) => ({
        key: `p${r.code}`,
        time: hhmm(r.depositDueAt),
        r,
        title: r.guest.fullName,
        meta: `Llega sin abono · vence hoy · abono ${cop(r.quote.deposit)}`,
        accent: "yellow" as const,
        icon: <ClockIcon size={16} />,
        kind: "plazo" as const,
      })),
  ]
    .filter((x) => filter === "todo" || x.kind === filter)
    .sort((a, b) => (a.time < b.time ? -1 : 1));
  const nowAt = items.findIndex((x) => x.time > nowTime);
  const marker = (
    <li key="now" aria-label={`Hora actual: ${nowTime}`} className="flex items-center gap-2 py-1">
      <span className="w-[46px] flex-none">
        <span className="rounded-ui bg-pink px-1.5 py-0.5 text-[11px] font-bold text-ink tabular-nums">{nowTime}</span>
      </span>
      <span aria-hidden="true" className="h-0 flex-1 border-t-[1.5px] border-dashed border-ink/50" />
    </li>
  );

  return (
    <section aria-labelledby="d-agenda" className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="d-agenda" className="text-[18px] leading-tight font-semibold tracking-[-0.015em] text-ink">
            {fmtDate(today)}
          </h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">Agenda de hoy</p>
        </div>
        <span id="d-agenda-filter" className="sr-only">
          Mostrar en la agenda
        </span>
        {/* El desplegable del panel, en píldora negra: el disparador es el del filtro, la lista es la de siempre. */}
        <Combobox
          value={filter}
          onChange={(v) => setFilter(v as AgendaFilter)}
          describedBy="d-agenda-filter"
          options={[
            { value: "todo", label: "Todo" },
            { value: "llegada", label: "Llegadas" },
            { value: "salida", label: "Salidas" },
            { value: "plazo", label: "Plazos" },
          ]}
          className="min-h-8! w-auto! min-w-[112px] rounded-ui! border-sidebar! bg-sidebar! py-0! pr-3! pl-3.5! text-[12.5px]! font-semibold text-white! hover:border-sidebar! focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-ink)_18%,transparent)]!"
        />
      </div>
      {items.length ? (
        <ol className="flex flex-col gap-2">
          {items.map((x, i) => {
            const past = x.time <= nowTime;
            return [
              i === nowAt ? marker : null,
              <li key={x.key} className={`flex items-start gap-2 transition-opacity ${past ? "opacity-55 hover:opacity-100" : ""}`}>
                <span className="w-[46px] flex-none pt-3 text-[12px] font-semibold text-ink-muted tabular-nums">{x.time}</span>
                <Link
                  href={paths.reserva(x.r.code)}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-ui bg-panel p-3 transition-colors hover:bg-line/80"
                >
                  <span aria-hidden="true" className={`grid size-9 flex-none place-items-center rounded-full text-ink ${ACCENT[x.accent].bg}`}>
                    {x.icon}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-semibold text-ink">{x.title}</span>
                    <span className="block truncate text-[12px] text-ink-muted">{x.meta}</span>
                  </span>
                </Link>
              </li>,
            ];
          })}
          {nowAt === -1 && marker}
        </ol>
      ) : (
        <EmptyState compact icon={<ClockIcon size={18} />} title="Sin movimientos programados hoy." />
      )}
      <Link href={paths.calendario()} className={buttonClass("primary", "lg", "w-full")}>
        Ver el calendario
      </Link>
    </section>
  );
}
