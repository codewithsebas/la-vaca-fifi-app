import { BLOCKING_STATUSES } from "@/lib/booking";
import { todayISO } from "@/lib/format";
import { isMissingTable } from "@/lib/server/db";
import { json, requireStaff, route } from "@/lib/server/http";
import { createServiceClient } from "@/lib/supabase/server";
import type { BookingPending } from "@/lib/types";

// GET /api/admin/channels/pending → reservas del panel y de la web que Booking aún no ha visto: se crearon o cambiaron
// después de la última vez que Booking descargó el calendario de su cabaña (last_fetched_at). Mientras tanto Booking puede
// vender esas noches. Las importadas no cuentan (vienen de Booking). Sin calendario conectado, Booking no vende la cabaña.
export const GET = route(async () => {
  const { error } = await requireStaff();
  if (error) return error;
  const sb = createServiceClient();
  const [cals, res] = await Promise.all([
    sb.from("channel_calendars").select("cabin_type_id, unit, import_url, last_fetched_at"),
    sb.from("reservations").select("code, cabin_type_id, unit, updated_at").in("status", BLOCKING_STATUSES).gt("check_out", todayISO()).neq("source", "import"),
  ]);
  const err = cals.error ?? res.error;
  if (err) {
    if (isMissingTable(err)) return json([] satisfies BookingPending[]);
    throw err;
  }
  const fetchedOf = new Map(cals.data!.filter((c) => c.import_url).map((c) => [`${c.cabin_type_id}:${c.unit}`, c.last_fetched_at]));
  const out: BookingPending[] = [];
  for (const r of res.data!) {
    const key = `${r.cabin_type_id}:${r.unit}`;
    if (!fetchedOf.has(key)) continue;
    const fetchedAt = fetchedOf.get(key) ?? null;
    if (!fetchedAt || Date.parse(r.updated_at) > Date.parse(fetchedAt)) out.push({ code: r.code, changedAt: r.updated_at, bookingReadAt: fetchedAt });
  }
  return json(out);
});
