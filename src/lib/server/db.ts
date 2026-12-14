import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BLOCKING_STATUSES, channelBlocks, type Occupancy, type Units } from "@/lib/booking";
import type { Database, Tables } from "@/lib/supabase/database.types";
import { config } from "@/lib/config";
import { addDays, todayISO } from "@/lib/format";
import type {
  AdminNotification,
  Bathroom,
  BathroomBlock,
  BathroomStatus,
  Block,
  CabinType,
  ChannelStay,
  ClientEntry,
  ClientProfile,
  Companion,
  DocType,
  EmailKind,
  EmailRecord,
  EmailStatus,
  NotificationKind,
  PaymentKind,
  PaymentProof,
  PaymentProvider,
  PaymentRecord,
  PaymentStatus,
  ProofStatus,
  PublicPayment,
  PublicReservation,
  Quote,
  RateSeason,
  PersonRates,
  SeasonDayRate,
  Reservation,
  ReservationSource,
  Severity,
  Trust,
} from "@/lib/types";
import { createServiceClient, hasServiceConfig } from "@/lib/supabase/server";
import { photoUrl } from "@/lib/server/site";

// Las consultas usan .throwOnError(): un fallo de la base de datos rechaza la promesa (→ 500 en route()).
export type Db = SupabaseClient<Database>;
type ReservationRow = Tables<"reservations">;

export function toCabinType(row: Tables<"cabin_types">): CabinType {
  return {
    version: row.version,
    id: row.id,
    nombre: row.nombre,
    precioPareja: row.precio_pareja,
    personaAdicional: row.persona_adicional,
    preciosPersonas: row.precios_personas as PersonRates,
    maxPersonas: row.max_personas,
    units: row.units,
    unitLabels: row.unit_labels,
    dayRates: (row.day_rates ?? []) as SeasonDayRate[],
    badge: row.badge,
    descripcion: row.descripcion,
    caracteristicas: row.caracteristicas,
    fotos: row.fotos.map(photoUrl),
    activa: row.activa,
    sort: row.sort,
  };
}

// Todas las cabañas (el panel) o solo las activas (sitio público, disponibilidad y nuevas reservas).
export async function loadCabinTypes(sb: Db, { activeOnly = false } = {}) {
  let q = sb.from("cabin_types").select("*").order("sort").order("created_at");
  if (activeOnly) q = q.eq("activa", true);
  const { data: rows } = await q.throwOnError();
  const units: Units = {};
  rows.forEach((r) => (units[r.id] = r.units));
  return { rows, types: rows.map(toCabinType), units };
}

export const toSeason = (s: Tables<"rate_seasons">): RateSeason => ({
  version: s.version,
  id: s.id,
  cabinTypeId: s.cabin_type_id,
  nombre: s.nombre,
  from: s.from_date,
  to: s.to_date,
  precioPareja: s.precio_pareja,
  personaAdicional: s.persona_adicional,
  preciosPersonas: s.precios_personas as PersonRates,
  activa: s.activa,
  dayRates: Array.isArray(s.day_rates) ? (s.day_rates as SeasonDayRate[]) : [],
});

export async function loadSeasons(sb: Db, { activeOnly = false } = {}) {
  let q = sb.from("rate_seasons").select("*").order("from_date");
  if (activeOnly) q = q.eq("activa", true);
  const { data } = await q.throwOnError();
  return data.map(toSeason);
}

// Porcentaje del abono para confirmar (Condiciones de pago); sin configurar, el de lib/config.
export async function loadDepositPct(sb: Db) {
  const { data } = await sb.from("site_settings").select("deposit_pct").maybeSingle().throwOnError();
  return data?.deposit_pct ?? config.depositPct;
}

// Tarifas vigentes para cotizar: cabañas activas, unidades, temporadas activas y el porcentaje del abono.
export async function loadPricing(sb: Db) {
  const [{ types, units }, seasons, depositPct] = await Promise.all([
    loadCabinTypes(sb, { activeOnly: true }),
    loadSeasons(sb, { activeOnly: true }),
    loadDepositPct(sb),
  ]);
  return { types, units, seasons, depositPct };
}

// Reservas activas, bloqueos y noches ocupadas en Booking que tocan alguna noche entre firstNight y lastNight (inclusive).
// Las de Booking entran como bloqueos (channelBlocks): cuentan igual en toda la lógica de disponibilidad.
export async function loadOccupancy(sb: Db, firstNight: string, lastNight: string, cabinTypeId?: string): Promise<Occupancy> {
  let rq = sb
    .from("reservations")
    .select("code, cabin_type_id, unit, check_in, check_out, status")
    .in("status", BLOCKING_STATUSES)
    .lte("check_in", lastNight)
    .gt("check_out", firstNight);
  let bq = sb.from("blocks").select("cabin_type_id, unit, from_date, to_date").lte("from_date", lastNight).gte("to_date", firstNight);
  if (cabinTypeId) {
    rq = rq.eq("cabin_type_id", cabinTypeId);
    bq = bq.eq("cabin_type_id", cabinTypeId);
  }
  const [{ data: rs }, { data: bs }, stays] = await Promise.all([
    rq.throwOnError(),
    bq.throwOnError(),
    loadChannelStays(sb, firstNight, lastNight, cabinTypeId),
  ]);
  return {
    reservations: rs.map((r) => ({ code: r.code, cabinTypeId: r.cabin_type_id, unit: r.unit, checkIn: r.check_in, checkOut: r.check_out, status: r.status })),
    blocks: [
      ...bs.map((b) => ({ cabinTypeId: b.cabin_type_id, unit: b.unit, from: b.from_date, to: b.to_date })),
      ...channelBlocks(stays).map((b) => ({ cabinTypeId: b.cabinTypeId, unit: b.unit, from: b.from, to: b.to })),
    ],
  };
}

/* ───────────── Booking.com (calendarios iCal) ───────────── */

// Fila de channel_stays → ChannelStay (también la usan /admin/channels y la sincronización del panel).
export function channelStayOf(s: Tables<"channel_stays">): ChannelStay {
  return {
    id: s.id,
    calendarId: s.calendar_id,
    cabinTypeId: s.cabin_type_id,
    unit: s.unit,
    checkIn: s.check_in,
    checkOut: s.check_out,
    summary: s.summary,
    echo: s.echo,
    firstSeenAt: s.first_seen_at,
    removedAt: s.removed_at,
    reservationCode: s.reservation_code,
    reviewKind: (s.review_kind as ChannelStay["reviewKind"]) ?? null,
    reviewNote: s.review_note ?? "",
    reviewedAt: s.reviewed_at ?? null,
  };
}

// Sin la migración de Booking las tablas no existen: se trata como «sin calendarios». Cualquier otro error sí se propaga.
export const isMissingTable = (e: unknown) => ["PGRST205", "42P01"].includes((e as { code?: string } | null)?.code ?? "");

// Noches de Booking vigentes (sin removed_at) que tocan alguna noche entre firstNight y lastNight.
async function loadChannelStays(sb: Db, firstNight: string, lastNight: string, cabinTypeId?: string): Promise<ChannelStay[]> {
  let q = sb
    .from("channel_stays")
    .select("*")
    .is("removed_at", null)
    .eq("echo", false)
    .is("reservation_code", null)
    .lte("check_in", lastNight)
    .gt("check_out", firstNight);
  if (cabinTypeId) q = q.eq("cabin_type_id", cabinTypeId);
  const { data, error } = await q;
  if (error) {
    if (isMissingTable(error)) return [];
    throw error;
  }
  return data.map(channelStayOf);
}

// Para el panel: las noches de Booking desde hace un año (también las canceladas y los ecos, para el historial).
export async function loadPanelChannelStays(sb: Db): Promise<ChannelStay[]> {
  const { data, error } = await sb.from("channel_stays").select("*").gte("check_out", addDays(todayISO(), -400)).order("check_in");
  if (error) {
    if (isMissingTable(error)) return [];
    throw error;
  }
  return data.map(channelStayOf);
}

// Plazo del abono: libera las retenciones que vencieron sin abono.
// pg_cron lo aplica cada minuto; la API también antes de leer para no mostrar un estado de hace un minuto.
export async function runDeadlines() {
  await createServiceClient().rpc("run_payment_deadlines").throwOnError();
}

type PaymentRow = Tables<"payments">;

export const toPublicPayment = (p: PaymentRow): PublicPayment => ({
  reference: p.reference,
  kind: p.kind as PaymentKind,
  status: p.status as PaymentStatus,
  amount: p.amount,
  provider: p.provider as PaymentProvider,
  method: p.method,
  detail: p.status_detail,
  createdAt: p.created_at,
  expiresAt: p.expires_at,
  approvedAt: p.approved_at,
});

export const toPayment = (p: PaymentRow): PaymentRecord => ({ ...toPublicPayment(p), id: p.id, reservationCode: p.reservation_code });

export const toEmail = (e: Tables<"email_outbox">): EmailRecord => ({
  id: e.id,
  kind: e.kind as EmailKind,
  reservationCode: e.reservation_code,
  to: e.to_email,
  subject: e.subject,
  status: e.status as EmailStatus,
  attempts: e.attempts,
  lastError: e.last_error,
  sentAt: e.sent_at,
  createdAt: e.created_at,
  updatedAt: e.updated_at,
});

// Pagos de una reserva para el huésped (los 8 más recientes).
async function loadPublicPayments(sb: Db, codes: string[]) {
  const { data } = await sb
    .from("payments")
    .select("*")
    .in("reservation_code", codes)
    .order("created_at", { ascending: false })
    .limit(8 * codes.length)
    .throwOnError();
  return data.map(toPublicPayment);
}

// Cabañas de un grupo, la principal primero. Las canceladas se omiten salvo que lo esté todo el grupo.
export async function loadGroupRows(sb: Db, groupCode: string): Promise<ReservationRow[]> {
  const { data } = await sb.from("reservations").select("*").eq("group_code", groupCode).order("code").throwOnError();
  const live = data.filter((m) => m.status !== "cancelled");
  const rows = live.length ? live : data;
  return [...rows.filter((m) => m.code === groupCode), ...rows.filter((m) => m.code !== groupCode)];
}

// Lo que ve el huésped de una reserva con varias cabañas: la principal con las personas, valores y pagos del grupo.
export function toPublicGroup(rows: ReservationRow[], payments?: PublicPayment[]): PublicReservation {
  const [lead] = rows;
  if (rows.length < 2) return toPublic(lead, payments);
  const quotes = rows.map((m) => m.quote as Quote);
  const add = (f: (q: Quote) => number) => quotes.reduce((sum, q) => sum + f(q), 0);
  return {
    ...toPublic(lead, payments),
    quote: {
      ...quotes[0],
      base: add((q) => q.base),
      extraAmount: add((q) => q.extraAmount),
      total: add((q) => q.total),
      deposit: add((q) => q.deposit),
      balance: add((q) => q.balance),
    },
    paid: rows.reduce((sum, m) => sum + m.paid_amount, 0),
    cabins: rows.map((m) => ({ cabinTypeId: m.cabin_type_id, adults: m.adults, children: m.children, total: (m.quote as Quote).total })),
  };
}

export function toPublic(r: ReservationRow, payments?: PublicPayment[]): PublicReservation {
  return {
    code: r.code,
    status: r.status,
    checkIn: r.check_in,
    checkOut: r.check_out,
    cabinTypeId: r.cabin_type_id,
    quote: r.quote as Quote,
    depositDueAt: r.deposit_due_at,
    depositPaidAt: r.deposit_paid_at,
    balancePaidAt: r.balance_paid_at,
    paid: r.paid_amount,
    checkedInAt: r.checked_in_at,
    ...(payments && { payments }),
  };
}

// Vista del huésped completa: pagos, canal en tiempo real y hora del servidor.
export async function publicView(sb: Db, row: ReservationRow): Promise<PublicReservation> {
  const rows = row.group_code ? await loadGroupRows(sb, row.group_code) : [row];
  const r = rows[0] ?? row;
  return {
    ...toPublicGroup(
      rows.length ? rows : [row],
      await loadPublicPayments(
        sb,
        rows.map((m) => m.code),
      ),
    ),
    guestFirstName: r.guest_full_name.split(" ")[0],
    liveKey: r.live_key,
    serverNow: new Date().toISOString(),
  };
}

export function toReservation(r: ReservationRow & { reservation_notes?: { text: string; created_at: string }[] }): Reservation {
  return {
    ...toPublic(r),
    version: r.version,
    unit: r.unit,
    groupCode: r.group_code,
    adults: r.adults,
    children: r.children,
    pet: r.pet as Reservation["pet"],
    decoration: r.decoration as Reservation["decoration"],
    estimatedArrival: r.estimated_arrival,
    guest: {
      fullName: r.guest_full_name,
      docType: r.guest_doc_type as DocType,
      docNumber: r.guest_doc_number,
      email: r.guest_email,
      phone: r.guest_phone,
      city: r.guest_city,
    },
    companions: Array.isArray(r.companions) ? (r.companions as Companion[]) : [],
    specialRequests: r.special_requests,
    consents: r.consents as Reservation["consents"],
    createdAt: r.created_at,
    source: r.source as ReservationSource,
    externalRef: r.external_ref,
    channel: r.channel,
    commission: r.commission,
    clientKey: r.client_key ?? `${r.guest_doc_type}:${r.guest_doc_number.toUpperCase()}`,
    notes: (r.reservation_notes ?? []).sort((a, b) => (a.created_at < b.created_at ? -1 : 1)).map((n) => ({ at: n.created_at, text: n.text })),
  };
}

// Quién creó cada reserva del panel: el registro de actividad guarda el nombre de quien la insertó. Solo los
// superadministradores leen ese registro, así que se consulta con la clave del servidor y solo ese dato (nombres del
// equipo, que el equipo ya ve). Nunca lanza: sin el nombre, el panel dice «Creada por el equipo».
export async function withCreators(list: Reservation[]): Promise<Reservation[]> {
  const codes = list.filter((r) => r.source === "panel").map((r) => r.code);
  if (!codes.length || !hasServiceConfig()) return list;
  const names = new Map<string, string>();
  try {
    const sb = createServiceClient();
    for (let i = 0; i < codes.length; i += 150) {
      const { data } = await sb
        .from("activity_log")
        .select("entity_id, actor_name")
        .eq("entity", "reservations")
        .eq("action", "insert")
        .in("entity_id", codes.slice(i, i + 150))
        .not("actor_name", "is", null)
        .throwOnError();
      for (const a of data) if (a.entity_id && a.actor_name) names.set(a.entity_id, a.actor_name);
    }
  } catch (err) {
    console.error("No se pudo leer quién creó las reservas", err);
    return list;
  }
  return list.map((r) => (names.has(r.code) ? { ...r, createdBy: names.get(r.code) } : r));
}

export const toBathroom = (b: Tables<"bathrooms">): Bathroom => ({
  version: b.version,
  id: b.id,
  name: b.name,
  status: b.status as BathroomStatus,
  cabinTypeId: b.cabin_type_id,
  unit: b.unit,
  notes: b.notes,
  statusUpdatedAt: b.status_updated_at,
});

export const toBathroomBlock = (b: Tables<"bathroom_blocks">): BathroomBlock => ({
  version: b.version,
  id: b.id,
  bathroomId: b.bathroom_id,
  from: b.from_date,
  to: b.to_date,
  reason: b.reason,
  notes: b.notes,
});

// Baños y sus bloqueos (vigentes y del último año). Mientras la migración no esté aplicada, listas vacías.
export async function loadBathrooms(sb: Db): Promise<{ bathrooms: Bathroom[]; blocks: BathroomBlock[] }> {
  const [b, k] = await Promise.all([
    sb.from("bathrooms").select("*").order("name"),
    sb.from("bathroom_blocks").select("*").gte("to_date", addDays(todayISO(), -365)).order("from_date"),
  ]);
  const error = b.error ?? k.error;
  if (error) {
    if (["PGRST205", "42P01"].includes(error.code ?? "")) return { bathrooms: [], blocks: [] };
    throw error;
  }
  return { bathrooms: (b.data ?? []).map(toBathroom), blocks: (k.data ?? []).map(toBathroomBlock) };
}

export function toBlock(b: Tables<"blocks">): Block {
  return { version: b.version, id: b.id, cabinTypeId: b.cabin_type_id, unit: b.unit, from: b.from_date, to: b.to_date, reason: b.reason, notes: b.notes };
}

export const toProof = (p: Tables<"payment_proofs">): PaymentProof => ({
  version: p.version,
  id: p.id,
  reservationCode: p.reservation_code,
  fileName: p.file_name,
  mime: p.mime,
  size: p.size,
  note: p.note,
  status: p.status as ProofStatus,
  reviewNote: p.review_note,
  reviewedAt: p.reviewed_at,
  createdAt: p.created_at,
});

export const toNotification = (n: Tables<"admin_notifications">): AdminNotification => ({
  id: n.id,
  kind: n.kind as NotificationKind,
  title: n.title,
  body: n.body,
  reservationCode: n.reservation_code,
  readAt: n.read_at,
  createdAt: n.created_at,
});

const toEntry = (e: Tables<"client_entries">): ClientEntry => ({
  id: e.id,
  kind: e.kind as ClientEntry["kind"],
  severity: e.severity as Severity | null,
  text: e.text,
  reservationCode: e.reservation_code,
  createdAt: e.created_at,
});

// Perfiles internos de clientes con sus registros, indexados por client_key.
export async function loadClients(sb: Db, clientKey?: string | string[]) {
  let pq = sb.from("client_profiles").select("*, client_entries(*)");
  if (clientKey) pq = Array.isArray(clientKey) ? pq.in("client_key", clientKey) : pq.eq("client_key", clientKey);
  const { data } = await pq.throwOnError();
  const out: Record<string, ClientProfile> = {};
  for (const p of data) {
    out[p.client_key] = {
      version: p.version,
      clientKey: p.client_key,
      rating: p.rating,
      trust: p.trust as Trust,
      tags: p.tags,
      preferences: p.preferences,
      summary: p.summary,
      updatedAt: p.updated_at,
      entries: (p.client_entries ?? []).map(toEntry).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    };
  }
  return out;
}

// 23P01: una restricción de exclusión rechazó un cruce de fechas (reservas, bloqueos o temporadas).
export const isExclusionViolation = (e: unknown) => (e as { code?: string } | null)?.code === "23P01";
