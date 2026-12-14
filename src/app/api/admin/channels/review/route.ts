import type { NextRequest } from "next/server";
import { channelStayOf } from "@/lib/server/db";
import { fail, json, readJson, requireStaff, route } from "@/lib/server/http";
import { createActorClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// POST /api/admin/channels/review { stayId } → alguien del equipo ya miró esa estadía en el extranet: deja de pedirse. No
// cambia la ocupación ni las reservas, y queda en el registro de actividad.
export const POST = route(async (req: NextRequest) => {
  const { me, error } = await requireStaff();
  if (error) return error;
  const b = await readJson<{ stayId?: string }>(req);
  if (!b || typeof b.stayId !== "string" || !UUID.test(b.stayId)) return fail(400, "INVALID_BODY");
  const sb = await createActorClient(me.id);
  const { data } = await sb
    .from("channel_stays")
    .update({ reviewed_at: new Date().toISOString() })
    .eq("id", b.stayId)
    .not("review_kind", "is", null)
    .select("*")
    .maybeSingle()
    .throwOnError();
  return data ? json(channelStayOf(data)) : fail(404, "NOT_FOUND");
});
