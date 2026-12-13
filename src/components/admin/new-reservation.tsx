"use client";

// Nueva reserva tomada por el equipo (WhatsApp, teléfono, en persona). Toma la cabaña con las mismas reglas que la web y
// queda confirmada de una vez: aparta las fechas aunque el huésped aún no haya pagado. Si ya pagó, se registra de una vez:
// son dos operaciones, crear y registrar el pago, una tras otra (el correo de confirmación espera al pago).
// Varias cabañas («Agregar otra cabaña»): mismas fechas y huésped, un solo pago y un solo correo (lib/groups).
import { useState } from "react";
import { CalendarIcon, CheckIcon, CloseIcon, HomeIcon, PlusIcon, UsersIcon, WalletIcon, WarningIcon } from "@/components/ui/icons";
import { api, type ApiError, type ValidationError } from "@/lib/client/api";
import {
  MAX_GROUP_CABINS,
  busyBlocks,
  computeQuote,
  findUnit,
  normalizePhone,
  personSteps,
  rateFrom,
  splitTotal,
  unitFree,
  validateCompanions,
  unitLabel,
  withTotal,
  type Occupancy,
} from "@/lib/booking";
import { addDays, cop, fmtDate, nightsBetween, plural } from "@/lib/format";
import { CompanionFields } from "@/components/admin/companions";
import { depositPctOf } from "@/lib/payments";
import { groupMoney } from "@/lib/groups";
import type { Companion, DocType, ManualReservationInput, ManualReservationResult, PayMethod, Quote, Reservation } from "@/lib/types";
import { Combobox } from "@/components/ui/combobox";
import { typeMarks, unitMarks } from "@/lib/admin-metrics";
import { useAdmin } from "@/components/admin/context";
import { BookingCloseHint } from "@/components/admin/booking-alerts";
import { DateRangePicker } from "@/components/admin/date-picker";
import { PaymentFields, type PayChoice, type PayOption } from "@/components/admin/payment-fields";
import { paths } from "@/components/admin/routes";
import { adminInput } from "@/components/admin/shared";
import { Button, Callout, Field, FieldError, IconButton, Modal, MoneyInput, Segmented, Stepper, Switch } from "@/components/admin/ui";

// Lo que llega ya elegido (desde el calendario: una cabaña y unas fechas).
export type NewReservationDraft = { cabinTypeId?: string; unit?: number | null; checkIn?: string | null; checkOut?: string | null };

type Form = {
  type: string;
  unit: string; // "" = la primera libre
  checkIn: string | null;
  checkOut: string | null;
  adults: number;
  children: number;
  pet: boolean;
  fullName: string;
  phone: string;
  email: string;
  docType: DocType;
  docNumber: string;
  city: string;
  companions: Companion[]; // los demás huéspedes
  notes: string;
  special: boolean;
  total: number;
  payNow: boolean;
  payChoice: PayChoice;
  payCustom: number;
  payMethod: PayMethod | null;
  payNote: string;
};

// Otra cabaña de la misma reserva.
type Extra = { type: string; unit: string; adults: number; children: number };

const DOCS: { value: DocType; label: string }[] = [
  { value: "CC", label: "CC" },
  { value: "CE", label: "CE" },
  { value: "Pasaporte", label: "Pasaporte" },
  { value: "PPT", label: "PPT" },
];

// Valor del selector de cabaña: «tipo:unidad»; sin unidad, cualquiera libre de ese tipo.
const pickValue = (typeId: string, unit: string) => `${typeId}:${unit}`;

// "2 personas" · "2 a 4 personas" · "hasta 4 personas": para cuántos es una cabaña según su tabla de precios.
function peopleText(c: { maxPersonas: number; preciosPersonas?: Record<string, number> }) {
  const from = personSteps(c.preciosPersonas)[0];
  if (!from) return c.maxPersonas <= 2 ? plural(c.maxPersonas, "persona", "personas") : `hasta ${c.maxPersonas} personas`;
  return from >= c.maxPersonas ? plural(c.maxPersonas, "persona", "personas") : `${from} a ${c.maxPersonas} personas`;
}

const ERRORS: Record<string, string> = {
  DATES_UNAVAILABLE: "Esas fechas ya no están libres en esa cabaña. Elige otras o deja que el sistema asigne una unidad.",
  NEEDS_CONNECTION: "Una reserva con varias cabañas se crea con conexión. Vuelve a intentarlo cuando haya internet.",
};

export function NewReservationDialog({ draft, onClose }: { draft: NewReservationDraft; onClose: () => void }) {
  const { data, setData, reload, today, cabinLabel, onAuthError, toast, go } = useAdmin();
  const cabins = data.cabinTypes.filter((c) => c.activa && c.units > 0);
  const first = cabins.find((c) => c.id === draft.cabinTypeId) ?? cabins[0];
  const [f, setF] = useState<Form>({
    type: first?.id ?? "",
    unit: draft.unit ? String(draft.unit) : "",
    checkIn: draft.checkIn ?? null,
    checkOut: draft.checkOut ?? null,
    adults: 2,
    children: 0,
    pet: false,
    fullName: "",
    phone: "",
    email: "",
    docType: "CC",
    docNumber: "",
    city: "",
    companions: [],
    notes: "",
    special: false,
    total: 0,
    payNow: false,
    payChoice: "deposit",
    payCustom: 0,
    payMethod: null,
    payNote: "",
  });
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  const [extra, setExtra] = useState<Extra[]>([]);
  const setX = (i: number, p: Partial<Extra>) => setExtra((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [server, setServer] = useState<Record<string, string>>({});
  const [done, setDone] = useState<ManualReservationResult | null>(null);
  const [payFailed, setPayFailed] = useState(false);

  const type = cabins.find((c) => c.id === f.type);
  const units = type?.units ?? 0;
  const unit = f.unit ? Number(f.unit) : null;
  const blocks = busyBlocks(data);
  const occ = { reservations: data.reservations, blocks };
  const range = f.checkIn && f.checkOut && f.checkOut > f.checkIn ? { ci: f.checkIn, co: f.checkOut } : null;
  // Sin useMemo a mano: el compilador de React lo memoriza (allocate recibe las mismas listas).
  const marks = type
    ? unit
      ? unitMarks(data.reservations, blocks, type.id, unit, today, addDays(today, 400))
      : typeMarks(data.reservations, blocks, type.id, units, today, addDays(today, 400))
    : {};
  // Todas las cabañas: la primera y las agregadas. Cada una toma su unidad (la elegida o la primera libre) y la siguiente
  // del mismo tipo ya no la ve, como lo hace el servidor.
  const all: Extra[] = [{ type: f.type, unit: f.unit, adults: f.adults, children: f.children }, ...extra];
  const typeOf = (id: string) => cabins.find((c) => c.id === id);
  const alloc = allocate(all, cabins, { reservations: data.reservations, blocks }, range);
  const free = !type || !range ? true : alloc[0] > 0;
  const guests = f.adults + f.children;
  const pct = data.site.settings.depositPct;
  const rates = all.map((c) => {
    const t = typeOf(c.type);
    return t && range ? computeQuote(t, range.ci, range.co, c.adults + c.children, data.seasons, pct) : null;
  });
  const ready = rates.every((q): q is Quote => !!q);
  const rate: Quote | null = ready ? sumQuotes(rates as Quote[]) : null;
  // Precio especial: es del grupo; se reparte entre las cabañas en proporción a su tarifa.
  const quotes: Quote[] | null = ready
    ? f.special && f.total
      ? splitTotal(rates as Quote[], f.total).map((t, i) => withTotal((rates as Quote[])[i], t, pct))
      : (rates as Quote[])
    : null;
  const quote = quotes ? sumQuotes(quotes) : null;

  // Pago recibido al crear: el abono solo se ofrece si es menos que el total (con un abono del 100 %, es lo mismo).
  const offerDeposit = !!quote && quote.deposit > 0 && quote.deposit < quote.total;
  const payChoice: PayChoice = f.payChoice === "deposit" && !offerDeposit ? "full" : f.payChoice;
  const payAmount = !quote ? 0 : payChoice === "full" ? quote.total : payChoice === "deposit" ? quote.deposit : f.payCustom;
  const payOptions: PayOption[] = [
    { value: "full", label: "Pago completo", hint: quote ? cop(quote.total) : "Elige las fechas" },
    ...(offerDeposit ? [{ value: "deposit" as const, label: `Abono del ${depositPctOf(quote)} %`, hint: cop(quote.deposit) }] : []),
    { value: "custom", label: "Otro valor", hint: "El que recibiste" },
  ];
  const payAmountError =
    payChoice !== "custom"
      ? ""
      : f.payCustom <= 0
        ? "Escribe el valor que recibiste."
        : quote && f.payCustom > quote.total
          ? `No puede ser más que el total (${cop(quote.total)}).`
          : "";

  const errs: Record<string, string> = {};
  if (!type) errs.cabinTypeId = "Elige la cabaña.";
  if (!range) errs.checkIn = "Elige la llegada y la salida.";
  else if (!free) errs.checkIn = unit ? `${cabinLabel(type!.id, unit)} no está libre en esas fechas.` : "No hay unidades libres de esta cabaña en esas fechas.";
  else if (nightsBetween(range.ci, range.co) > 30) errs.checkIn = "La estadía máxima es de 30 noches.";
  if (type && guests > type.maxPersonas) errs.adults = `Máximo ${type.maxPersonas} personas en esta cabaña.`;
  extra.forEach((c, i) => {
    const t = typeOf(c.type);
    if (!t) errs[`more.${i}`] = "Elige la cabaña.";
    else if (c.adults + c.children > t.maxPersonas) errs[`more.${i}`] = `Máximo ${t.maxPersonas} personas en esta cabaña.`;
    else if (range && !alloc[i + 1])
      errs[`more.${i}`] = c.unit
        ? `${cabinLabel(t.id, Number(c.unit))} no está libre en esas fechas.`
        : "No quedan unidades libres de esta cabaña en esas fechas.";
  });
  if (f.fullName.trim().length < 3) errs["guest.fullName"] = "Escribe el nombre completo.";
  if (!/^\+\d{8,15}$/.test(normalizePhone(f.phone))) errs["guest.phone"] = "Escribe el celular con WhatsApp.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) errs["guest.email"] = "Escribe un correo válido: ahí le llega la confirmación.";
  if (!/^[A-Za-z0-9]{5,15}$/.test(f.docNumber.trim())) errs["guest.docNumber"] = "Escribe el número de documento (sin puntos).";
  // Todas las personas de la reserva (todas las cabañas): el titular y hasta ese total menos uno acompañantes.
  const people = all.reduce((s, c) => s + c.adults + c.children, 0);
  Object.assign(errs, validateCompanions(f.companions, people));
  if (f.special && (!f.total || f.total < 10_000)) errs.total = "Escribe el precio acordado.";
  if (f.payNow && payAmountError) errs.payAmount = payAmountError;
  if (f.payNow && !f.payMethod) errs.payMethod = "Elige si pagó en efectivo o por transferencia.";
  const err = (k: string) => (tried ? (errs[k] ?? server[k]) : server[k]);
  const blocked = Object.keys(errs).length > 0;

  // La reserva ya existe: si el pago no entra, no se pierde nada y se puede registrar desde su ficha.
  async function registerPayment(code: string) {
    try {
      const r = await api.admin.action({
        code,
        // Ya nace confirmada: el pago entra como cualquier pago de una reserva confirmada.
        action: "balance",
        method: f.payMethod!,
        note: f.payNote.trim(),
        ...(payChoice === "full" ? { full: true } : { amount: payAmount }),
        ...(extra.length > 0 && { group: true }),
      });
      if (r.status !== 200) return false;
      await reload();
      return true;
    } catch {
      return false;
    }
  }

  async function save() {
    setTried(true);
    setError("");
    if (blocked || busy || !type || !range) return;
    setBusy(true);
    const body: ManualReservationInput = {
      cabinTypeId: type.id,
      unit,
      checkIn: range.ci,
      checkOut: range.co,
      adults: f.adults,
      children: f.children,
      pet: { hasPet: f.pet, smallBreedConfirmed: f.pet },
      guest: { fullName: f.fullName.trim(), docType: f.docType, docNumber: f.docNumber.trim(), email: f.email.trim(), phone: f.phone, city: f.city.trim() },
      ...(f.companions.length > 0 && { companions: f.companions }),
      estimatedArrival: "",
      specialRequests: f.notes.trim(),
      total: f.special && f.total ? f.total : null,
      ...(f.payNow && { paymentFollows: true }),
      ...(extra.length > 0 && {
        more: extra.map((c) => ({ cabinTypeId: c.type, unit: c.unit ? Number(c.unit) : null, adults: c.adults, children: c.children })),
      }),
    };
    try {
      const r = await api.admin.createReservation(body);
      if (r.status === 401 || r.status === 403) return onAuthError();
      if (r.status === 201 && r.data && "reservation" in r.data) {
        const result = r.data;
        const created = result.group ?? [result.reservation];
        setData((d) => ({ ...d, reservations: [...created, ...d.reservations.filter((x) => !created.some((c) => c.code === x.code))] }));
        const paid = f.payNow ? await registerPayment(result.reservation.code) : false;
        if (f.payNow && !paid) setPayFailed(true);
        setDone(result);
        toast(paid ? `Reserva ${result.reservation.code} creada y pago de ${cop(payAmount)} registrado` : `Reserva ${result.reservation.code} creada`);
        return;
      }
      if (r.status === 422 && r.data && "fields" in r.data) {
        setServer((r.data as ValidationError).fields);
        setError("Revisa los campos marcados.");
        return;
      }
      setError(ERRORS[(r.data as ApiError | null)?.error ?? ""] ?? "No se pudo crear la reserva. Inténtalo de nuevo.");
    } catch {
      setError("Error de conexión. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <Created
        result={done}
        payFailed={payFailed}
        onClose={onClose}
        onOpen={() => {
          onClose();
          go(paths.reserva(done.reservation.code));
        }}
      />
    );

  // Una sola lista, por número de cabaña como se conocen en la finca: cada una con su tipo, personas, precio y si está libre.
  // Al final, «cualquiera libre» por tipo: al guardar se asigna la primera cabaña libre todas las noches (como en la web).
  const cabinOptions = [
    ...cabins
      .flatMap((c) =>
        Array.from({ length: c.units }, (_, i) => {
          const u = i + 1;
          const ok = !range || unitFree(occ, c.units, c.id, u, range.ci, range.co);
          return {
            n: unitLabel(c, u),
            value: pickValue(c.id, String(u)),
            label: `Cabaña ${unitLabel(c, u)}`,
            description: `${c.nombre} · ${peopleText(c)} · desde ${cop(rateFrom(c).price)}${range ? (ok ? " · Libre" : " · Ocupada en esas fechas") : ""}`,
            keywords: c.nombre,
          };
        }),
      )
      .sort((x, y) => (Number(x.n) || Infinity) - (Number(y.n) || Infinity) || x.n.localeCompare(y.n))
      .map((o) => ({ value: o.value, label: o.label, description: o.description, keywords: o.keywords })),
    ...cabins
      .filter((c) => c.units > 1)
      .map((c) => ({
        value: pickValue(c.id, ""),
        label: `Cualquiera libre · ${c.nombre}`,
        description: `${peopleText(c)} · desde ${cop(rateFrom(c).price)} · se asigna la primera libre en esas fechas`,
        keywords: c.nombre,
      })),
  ];
  const picked = (typeId: string, u: string) => pickValue(typeId, u || (typeOf(typeId)?.units === 1 ? "1" : ""));
  const pick = (v: string) => {
    const [typeId, u] = v.split(":");
    return { type: typeId, unit: u ?? "" };
  };
  // Si cobra desde más personas de las que vienen, se avisa: se cobra la primera fila de su tabla.
  const minNote = (typeId: string, people: number) => {
    const t = typeOf(typeId);
    const from = personSteps(t?.preciosPersonas)[0];
    return t && from && people < from
      ? `Esta cabaña cobra desde ${plural(from, "persona", "personas")}: con ${people} se cobra la tarifa de ${from}.`
      : undefined;
  };

  return (
    // Es un formulario largo: un clic afuera por error no debe borrar lo escrito. Se cierra con la X o con Cancelar.
    <Modal
      onClose={onClose}
      labelledBy="nr-title"
      dismissOnBackdrop={false}
      initialFocus={range ? "[data-autofocus]" : "[data-dates] button"}
      className="m-auto w-[calc(100%-32px)] max-w-[1240px] rounded-ui p-0"
    >
      <div className="flex flex-col gap-5 p-4 pb-0 sm:p-5 sm:pb-0">
        <div className="flex items-start gap-3.5">
          <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-full bg-success-soft text-success">
            <CalendarIcon size={18} variant="plus" />
          </span>
          <div className="min-w-0 flex-1 pt-1">
            <h2 id="nr-title" className="text-[18px] font-bold tracking-[-0.02em] text-ink">
              Nueva reserva
            </h2>
            <p className="text-[13.5px] text-ink-muted">
              La reserva queda confirmada al crearla y aparta las fechas. Si el huésped ya pagó, registra el pago aquí mismo.
            </p>
          </div>
          <IconButton label="Cerrar" onClick={onClose} className="flex-none">
            <CloseIcon size={18} />
          </IconButton>
        </div>

        {/* Tres columnas en pantallas anchas: estadía, huésped y pago (con el resumen). En el celular, una debajo de otra. */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:gap-0">
          {/* Estadía */}
          <section aria-labelledby="nr-stay" className="flex min-w-0 flex-col gap-3 pb-4 lg:pr-6">
            <h3 id="nr-stay" className="flex items-center gap-2 text-[12px] font-bold tracking-[.06em] text-ink-muted uppercase">
              <HomeIcon size={14} />
              Estadía
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Cabaña" className="col-span-2" error={err("cabinTypeId")} hint={minNote(f.type, guests)}>
                {(p) => (
                  <Combobox
                    id={p.id}
                    describedBy={p["aria-describedby"]}
                    value={picked(f.type, f.unit)}
                    onChange={(v) => set(pick(v))}
                    options={cabinOptions}
                    searchPlaceholder="Número o tipo de cabaña…"
                  />
                )}
              </Field>
              <Field label="Llegada y salida" className="col-span-2" error={err("checkIn")}>
                {(p) => (
                  <div data-dates className="contents">
                    <DateRangePicker
                      id={p.id}
                      describedBy={p["aria-describedby"]}
                      invalid={!!p["aria-invalid"]}
                      mode="nights"
                      from={f.checkIn}
                      to={f.checkOut}
                      min={today}
                      marks={marks}
                      legend
                      onChange={(checkIn, checkOut) => set({ checkIn, checkOut })}
                      placeholder="Elegir fechas"
                    />
                  </div>
                )}
              </Field>
              <div className="col-span-2 grid grid-cols-2 gap-3">
                <Field label="Adultos" error={err("adults")}>
                  {(p) => <Stepper id={p.id} value={f.adults} onChange={(v) => set({ adults: v })} min={1} max={type?.maxPersonas ?? 20} />}
                </Field>
                <Field label="Niños">
                  {(p) => (
                    <Stepper id={p.id} value={f.children} onChange={(v) => set({ children: v })} min={0} max={Math.max(0, (type?.maxPersonas ?? 20) - 1)} />
                  )}
                </Field>
              </div>
              {extra.map((c, i) => {
                const t = typeOf(c.type);
                return (
                  <fieldset key={i} className="col-span-2 grid grid-cols-2 gap-3 rounded-ui border border-line p-3">
                    <legend className="flex w-full items-center justify-between gap-2 px-1 text-[13px] font-semibold text-ink">{`Cabaña ${i + 2}`}</legend>
                    <div className="col-span-2 -mt-2 flex items-start justify-end">
                      <Button size="sm" variant="ghost" icon={<CloseIcon size={14} />} onClick={() => setExtra((xs) => xs.filter((_, j) => j !== i))}>
                        Quitar
                      </Button>
                    </div>
                    <Field label="Cabaña" className="col-span-2" error={err(`more.${i}`)} hint={minNote(c.type, c.adults + c.children)}>
                      {(p) => (
                        <Combobox
                          id={p.id}
                          describedBy={p["aria-describedby"]}
                          value={picked(c.type, c.unit)}
                          onChange={(v) => setX(i, pick(v))}
                          options={cabinOptions}
                          searchPlaceholder="Número o tipo de cabaña…"
                        />
                      )}
                    </Field>
                    <Field label="Adultos">
                      {(p) => <Stepper id={p.id} value={c.adults} onChange={(v) => setX(i, { adults: v })} min={1} max={t?.maxPersonas ?? 20} />}
                    </Field>
                    <Field label="Niños">
                      {(p) => (
                        <Stepper
                          id={p.id}
                          value={c.children}
                          onChange={(v) => setX(i, { children: v })}
                          min={0}
                          max={Math.max(0, (t?.maxPersonas ?? 20) - 1)}
                        />
                      )}
                    </Field>
                  </fieldset>
                );
              })}
              {all.length < MAX_GROUP_CABINS && (
                <div className="col-span-2">
                  <Button
                    variant="secondary"
                    icon={<PlusIcon size={14} />}
                    onClick={() => setExtra((xs) => [...xs, { type: f.type, unit: "", adults: 2, children: 0 }])}
                  >
                    Agregar otra cabaña
                  </Button>
                  {extra.length > 0 && (
                    <p className="mt-1.5 text-[12.5px] text-ink-muted">Mismas fechas y huésped. Se crea con un solo código, un solo pago y un solo correo.</p>
                  )}
                </div>
              )}
              <div className="col-span-2">
                <Switch checked={f.pet} onChange={(v) => set({ pet: v })} label="Viene con mascota" description="Sin costo adicional, según las políticas." />
              </div>
            </div>
          </section>

          {/* Huésped */}
          <section aria-labelledby="nr-guest" className="flex min-w-0 flex-col gap-3 border-t border-line pt-4 pb-3 lg:border-t-0 lg:border-l lg:px-6 lg:pt-0">
            <h3 id="nr-guest" className="flex items-center gap-2 text-[12px] font-bold tracking-[.06em] text-ink-muted uppercase">
              <UsersIcon size={14} />
              Huéspedes
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Nombre completo del titular" className="col-span-2" error={err("guest.fullName")}>
                {(p) => (
                  <input
                    {...p}
                    data-autofocus
                    type="text"
                    autoComplete="off"
                    maxLength={120}
                    value={f.fullName}
                    onChange={(e) => set({ fullName: e.target.value })}
                    className={adminInput}
                  />
                )}
              </Field>
              <Field label="Celular (WhatsApp)" error={err("guest.phone")}>
                {(p) => (
                  <input
                    {...p}
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    maxLength={24}
                    value={f.phone}
                    onChange={(e) => set({ phone: e.target.value })}
                    placeholder="300 123 4567"
                    className={adminInput}
                  />
                )}
              </Field>
              <Field label="Ciudad (opcional)" error={err("guest.city")}>
                {(p) => (
                  <input
                    {...p}
                    type="text"
                    autoComplete="off"
                    maxLength={80}
                    value={f.city}
                    onChange={(e) => set({ city: e.target.value })}
                    className={adminInput}
                  />
                )}
              </Field>
              <Field label="Correo" className="col-span-2" error={err("guest.email")}>
                {(p) => (
                  <input
                    {...p}
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    maxLength={160}
                    value={f.email}
                    onChange={(e) => set({ email: e.target.value })}
                    className={adminInput}
                  />
                )}
              </Field>
              <fieldset className="col-span-2 flex min-w-0 flex-col gap-1.5">
                <legend className="mb-1.5 text-[13px] font-semibold text-ink">Tipo de documento</legend>
                <Segmented label="Tipo de documento" size="sm" value={f.docType} onChange={(v) => set({ docType: v })} options={DOCS} />
              </fieldset>
              <Field label="Número de documento" className="col-span-2" error={err("guest.docNumber")}>
                {(p) => (
                  <input
                    {...p}
                    type="text"
                    autoComplete="off"
                    maxLength={15}
                    value={f.docNumber}
                    onChange={(e) => set({ docNumber: e.target.value.replace(/[^A-Za-z0-9]/g, "") })}
                    className={adminInput}
                  />
                )}
              </Field>
              <CompanionFields list={f.companions} onChange={(companions) => set({ companions })} people={people} err={err} />
              <Field label="Notas (opcional)" className="col-span-2" error={err("specialRequests")}>
                {(p) => (
                  <textarea
                    {...p}
                    rows={2}
                    maxLength={1000}
                    value={f.notes}
                    onChange={(e) => set({ notes: e.target.value })}
                    className={`${adminInput} resize-y`}
                  />
                )}
              </Field>
            </div>
          </section>

          {/* Pago */}
          <section aria-labelledby="nr-pay" className="flex min-w-0 flex-col gap-3 border-t border-line pt-4 pb-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
            <h3 id="nr-pay" className="flex items-center gap-2 text-[12px] font-bold tracking-[.06em] text-ink-muted uppercase">
              <WalletIcon size={14} />
              Pago
            </h3>
            <Switch
              checked={f.special}
              onChange={(v) => set({ special: v, total: v && !f.total && rate ? rate.total : f.total })}
              label="Precio especial"
              description={
                rate ? `Tarifa vigente: ${cop(rate.total)}. Úsalo si acordaste otro valor con el huésped.` : "Úsalo si acordaste otro valor con el huésped."
              }
            />
            {f.special && (
              <Field label="Total acordado" error={err("total")} className="max-w-[260px]">
                {(p) => (
                  <MoneyInput id={p.id} value={f.total} onChange={(v) => set({ total: v })} invalid={!!p["aria-invalid"]} describedBy={p["aria-describedby"]} />
                )}
              </Field>
            )}
            <Switch
              checked={f.payNow}
              onChange={(v) => set({ payNow: v })}
              label="El huésped ya pagó"
              description="Registra el pago completo, el abono u otro valor."
            />
            {f.payNow ? (
              <PaymentFields
                options={payOptions}
                choice={payChoice}
                onChoice={(c) => set({ payChoice: c })}
                custom={f.payCustom}
                onCustom={(n) => set({ payCustom: n })}
                amountError={payAmountError}
                method={f.payMethod}
                onMethod={(m) => set({ payMethod: m })}
                note={f.payNote}
                onNote={(s) => set({ payNote: s })}
                tried={tried}
              />
            ) : (
              <p className="rounded-ui bg-paper/60 px-3 py-2.5 text-[12.5px] leading-relaxed text-ink-muted">
                La reserva queda <strong>confirmada</strong> y aparta las fechas. El pago se registra en su ficha cuando llegue.
              </p>
            )}
            {quote && quotes && range && alloc.every(Boolean) && (
              <Callout tone="success">
                {extra.length > 0 ? (
                  <>
                    <span className="font-semibold">{plural(all.length, "cabaña", "cabañas")}</span> · {fmtDate(range.ci)} → {fmtDate(range.co)} ·{" "}
                    {plural(nightsBetween(range.ci, range.co), "noche", "noches")}
                    <span className="mt-1 block">
                      {all.map((c, i) => (
                        <span key={i} className="block">
                          {`${cabinLabel(c.type, alloc[i])} · ${plural(c.adults + c.children, "persona", "personas")} · ${cop(quotes[i].total)}`}
                        </span>
                      ))}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="font-semibold">{cabinLabel(type!.id, unit ?? undefined)}</span>
                    {unit ? "" : " (la unidad se asigna al crear)"} · {fmtDate(range.ci)} → {fmtDate(range.co)} ·{" "}
                    {plural(nightsBetween(range.ci, range.co), "noche", "noches")} · {plural(guests, "persona", "personas")}
                  </>
                )}
                <span className="mt-1 block">
                  Total <strong>{cop(quote.total)}</strong>
                  {quote.adjustment ? ` (${quote.adjustment < 0 ? "descuento" : "recargo"} de ${cop(Math.abs(quote.adjustment))})` : ""} · abono sugerido{" "}
                  <strong>{cop(quote.deposit)}</strong>
                </span>
                {f.payNow && payAmount > 0 && !payAmountError && (
                  <span className="mt-1 block">
                    {`Se registra un pago de ${cop(payAmount)}`}
                    {payAmount < quote.total ? ` y con un saldo de ${cop(quote.total - payAmount)} por cobrar.` : " y pagada por completo."}
                  </span>
                )}
              </Callout>
            )}
            {error && <FieldError>{error}</FieldError>}
          </section>
        </div>
      </div>
      <div className="sticky bottom-0 z-10 flex flex-col-reverse gap-2 rounded-b-ui border-t border-line bg-[color-mix(in_srgb,var(--color-canvas)_70%,var(--color-paper))] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:px-6">
        <Button onClick={onClose}>Cancelar</Button>
        <Button
          variant="primary"
          loading={busy}
          disabled={tried && blocked}
          icon={blocked && tried ? <WarningIcon size={14} /> : <CheckIcon size={14} />}
          onClick={save}
        >
          {f.payNow && payAmount > 0 && !payAmountError ? `Crear y registrar ${cop(payAmount)}` : "Crear reserva"}
        </Button>
      </div>
    </Modal>
  );
}

// Reserva creada: siempre confirmada. Muestra lo pagado si se registró un pago, o lo que queda por cobrar.
function Created({ result, payFailed, onClose, onOpen }: { result: ManualReservationResult; payFailed: boolean; onClose: () => void; onOpen: () => void }) {
  const { data, cabinLabel } = useAdmin();
  // La reserva puede actualizarse en vivo (p. ej. otro miembro del equipo registró el abono): se muestra la versión más reciente.
  const lead: Reservation = data.reservations.find((x) => x.code === result.reservation.code) ?? result.reservation;
  // Varias cabañas: el estado es el de la principal y los valores, los del grupo.
  const group = (result.group ?? [result.reservation]).map((g) => data.reservations.find((x) => x.code === g.code) ?? g);
  const r = groupMoney(group.length ? group : [lead]);
  const paid = r.paid > 0;
  return (
    <Modal onClose={onClose} labelledBy="nr-done" className="m-auto w-[calc(100%-32px)] max-w-[600px] rounded-ui p-0">
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex items-start gap-3.5">
          <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-full bg-success-soft text-success">
            <CheckIcon size={18} />
          </span>
          <div className="min-w-0 pt-1">
            <h2 id="nr-done" className="text-[18px] font-bold tracking-[-0.02em] text-ink">
              {`Reserva ${r.code} creada`}
            </h2>
            <p className="text-[13.5px] text-ink-muted">
              {r.guest.fullName} · {group.length > 1 ? group.map((g) => cabinLabel(g.cabinTypeId, g.unit)).join(", ") : cabinLabel(r.cabinTypeId, r.unit)} ·{" "}
              {fmtDate(r.checkIn)} → {fmtDate(r.checkOut)}
            </p>
          </div>
        </div>
        <BookingCloseHint reservations={group} />
        {payFailed && !paid && (
          <Callout tone="warning" role="alert">
            La reserva quedó creada, pero <strong>el pago no se pudo registrar</strong>. Ábrela y regístralo desde su ficha.
          </Callout>
        )}
        {paid ? (
          <Callout tone="success">
            {r.paid >= r.quote.total
              ? `Confirmada y pagada por completo (${cop(r.paid)}).`
              : `Confirmada. Pago de ${cop(r.paid)} registrado; queda un saldo de ${cop(r.quote.total - r.paid)}.`}
          </Callout>
        ) : (
          <p className="text-[14px] text-ink">
            Queda <strong>confirmada</strong> y aparta las fechas, con <strong>{cop(r.quote.total)}</strong> por cobrar. Cuando el huésped pague, regístralo en
            la reserva.
          </p>
        )}
      </div>
      <div className="sticky bottom-0 z-10 flex flex-col-reverse gap-2 rounded-b-ui border-t border-line bg-[color-mix(in_srgb,var(--color-canvas)_70%,var(--color-paper))] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:px-6">
        <Button onClick={onClose}>Cerrar</Button>
        <Button variant="secondary" onClick={onOpen}>
          Ver la reserva
        </Button>
      </div>
    </Modal>
  );
}

// Suma de las tarifas de varias cabañas (el abono, el ajuste y el total del grupo).
function sumQuotes(qs: Quote[]): Quote {
  if (qs.length === 1) return qs[0];
  const add = (f: (q: Quote) => number) => qs.reduce((s, q) => s + f(q), 0);
  const adjustment = add((q) => q.adjustment ?? 0);
  return {
    ...qs[0],
    base: add((q) => q.base),
    extraAmount: add((q) => q.extraAmount),
    total: add((q) => q.total),
    deposit: add((q) => q.deposit),
    balance: add((q) => q.balance),
    ...(adjustment ? { adjustment } : { adjustment: undefined }),
  };
}

// Unidad de cada cabaña (0 = sin cupo): la elegida si está libre o la primera libre; la siguiente del mismo tipo ya no ve
// las anteriores, como lo hace el servidor.
function allocate(all: Extra[], cabins: { id: string; units: number }[], occ: Occupancy, range: { ci: string; co: string } | null): number[] {
  let taken = occ.blocks;
  return all.map((c) => {
    const t = cabins.find((x) => x.id === c.type);
    if (!t || !range) return 0;
    const o = { reservations: occ.reservations, blocks: taken };
    const u = c.unit ? (unitFree(o, t.units, t.id, Number(c.unit), range.ci, range.co) ? Number(c.unit) : 0) : findUnit(o, t.units, t.id, range.ci, range.co);
    if (u) taken = [...taken, { cabinTypeId: t.id, unit: u, from: range.ci, to: addDays(range.co, -1) }];
    return u;
  });
}
