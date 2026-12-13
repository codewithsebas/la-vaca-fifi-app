import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Db } from "@/lib/server/db";
import { fail, json, readJson, requireAdmin, syncRoute } from "@/lib/server/http";
import { loadSiteContent, PHOTO_BUCKET } from "@/lib/server/site";
import { CONTENT_LIMITS, UUID_RE, cleanOrder, isListKind, parseItem, type ListKind } from "@/lib/site-content";

// Elementos de la portada que se administran uno por uno (lib/site-content.ts): naturaleza, experiencias y lugares, galería,
// menú y preguntas frecuentes. Cada cambio se publica al instante (revalida el sitio) y responde con todo el contenido.

const TABLE: Record<ListKind, string> = {
  highlights: "site_highlights",
  gallery: "site_gallery",
  menuCategories: "site_menu_categories",
  menuItems: "site_menu_items",
  faqs: "site_faqs",
};
// Columna con la ruta de la foto, en las tablas que la tienen.
const PHOTO_COLUMN: Partial<Record<ListKind, "photo" | "path">> = { highlights: "photo", gallery: "path", menuItems: "photo" };
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 5 * 1024 * 1024;
const OWN = "content/"; // carpeta de las fotos que sube esta ruta: solo esas se borran de Storage

type Row = Record<string, unknown>;

// La tabla cambia según `kind`: consultas sin el tipo de una tabla concreta. Cada valor pasa antes por parseItem.
const from = (sb: Db, kind: ListKind) => (sb as unknown as SupabaseClient).from(TABLE[kind]);

const columnsOf = ({ photoAlt, categoryId, ...fields }: Row): Row => ({
  ...fields,
  ...(photoAlt !== undefined && { photo_alt: photoAlt }),
  ...(categoryId !== undefined && { category_id: categoryId }),
});

async function done(sb: Db) {
  revalidatePath("/", "layout");
  return json(await loadSiteContent(sb));
}

const removeFile = async (sb: Db, path: unknown) => {
  if (typeof path === "string" && path.startsWith(OWN)) await sb.storage.from(PHOTO_BUCKET).remove([path]);
};

// POST /api/admin/content (multipart: kind, id, data = JSON del elemento, file?, removePhoto?) → crea o edita el elemento `id`
// (lo genera el panel, así repetir la solicitud no lo duplica). Una foto nueva reemplaza la anterior.
export const POST = syncRoute(async (req: NextRequest) => {
  const { sb, error } = await requireAdmin("content");
  if (error) return error;
  const form = await req.formData().catch(() => null);
  const kind = form?.get("kind");
  const id = String(form?.get("id") ?? "");
  if (!form || !isListKind(kind) || !UUID_RE.test(id)) return fail(400, "INVALID_BODY");
  let data: unknown;
  try {
    data = JSON.parse(String(form.get("data") ?? ""));
  } catch {
    return fail(400, "INVALID_BODY");
  }
  const parsed = parseItem(kind, data);
  if ("errors" in parsed) return fail(422, "VALIDATION_ERROR", { fields: parsed.errors });

  const photoColumn = PHOTO_COLUMN[kind];
  const file = form.get("file");
  const ext = file instanceof File ? TYPES[file.type] : undefined;
  if (file !== null) {
    if (!photoColumn || !(file instanceof File)) return fail(400, "INVALID_BODY");
    if (!ext) return fail(415, "UNSUPPORTED_TYPE");
    if (file.size > MAX_BYTES) return fail(413, "TOO_LARGE");
  }

  const { data: current } = await from(sb, kind).select("*").eq("id", id).maybeSingle().throwOnError();
  const before = current as Row | null;
  if (kind === "gallery" && !before && !ext) return fail(422, "VALIDATION_ERROR", { fields: { photo: "Elige una foto." } });

  const row = columnsOf(parsed.fields as Row);
  if (kind === "menuItems") {
    const { count } = await from(sb, "menuCategories").select("id", { count: "exact", head: true }).eq("id", row.category_id).throwOnError();
    if (!count) return fail(422, "VALIDATION_ERROR", { fields: { categoryId: "Esa categoría ya no existe." } });
  }
  if (!before) {
    // Al final de su lista (la de su sección, en las tarjetas de Murillo).
    let q = from(sb, kind).select("sort");
    if (kind === "highlights") q = q.eq("section", row.section);
    const { data: rows } = await q.order("sort", { ascending: false }).throwOnError();
    const list = (rows ?? []) as { sort: number }[];
    const { max } = CONTENT_LIMITS[kind];
    if (list.length >= max) return fail(422, "VALIDATION_ERROR", { fields: { form: `Puedes tener hasta ${max} elementos en esta lista.` } });
    row.sort = (list[0]?.sort ?? 0) + 1;
  }

  // Primero la foto nueva, después la fila y al final se borra la anterior: si algo falla a mitad, el sitio sigue con la de antes.
  let uploaded: string | null = null;
  if (photoColumn && ext) {
    uploaded = `${OWN}${kind.toLowerCase()}/${id}-${Date.now()}.${ext}`;
    const f = file as File;
    const { error: upErr } = await sb.storage.from(PHOTO_BUCKET).upload(uploaded, f, { contentType: f.type, cacheControl: "31536000", upsert: false });
    if (upErr) throw upErr;
    row[photoColumn] = uploaded;
  } else if (photoColumn === "photo" && form.get("removePhoto") === "1") row.photo = null;

  try {
    if (before) await from(sb, kind).update(row).eq("id", id).throwOnError();
    else
      await from(sb, kind)
        .insert({ id, ...row })
        .throwOnError();
  } catch (e) {
    await removeFile(sb, uploaded);
    throw e;
  }
  if (before && photoColumn && photoColumn in row && before[photoColumn] !== row[photoColumn]) await removeFile(sb, before[photoColumn]);
  return done(sb);
});

// PATCH /api/admin/content { kind, order: [id, …] } → nuevo orden (de una sección o de una categoría: solo sus ids).
export const PATCH = syncRoute(async (req: NextRequest) => {
  const { sb, error } = await requireAdmin("content");
  if (error) return error;
  const b = await readJson<{ kind?: unknown; order?: unknown }>(req);
  const order = cleanOrder(b?.order);
  if (!b || !isListKind(b.kind) || !order) return fail(400, "INVALID_ORDER");
  const kind = b.kind;
  await Promise.all(
    order.map((id, i) =>
      from(sb, kind)
        .update({ sort: i + 1 })
        .eq("id", id)
        .throwOnError(),
    ),
  );
  return done(sb);
});

// DELETE /api/admin/content?kind=&id= → elimina el elemento y su foto. Una categoría con platos no se elimina.
export const DELETE = syncRoute(async (req: NextRequest) => {
  const { sb, error } = await requireAdmin("content");
  if (error) return error;
  const kind = req.nextUrl.searchParams.get("kind");
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!isListKind(kind) || !UUID_RE.test(id)) return fail(400, "INVALID_ID");
  if (kind === "menuCategories") {
    const { count } = await from(sb, "menuItems").select("id", { count: "exact", head: true }).eq("category_id", id).throwOnError();
    if (count) return fail(409, "CATEGORY_NOT_EMPTY", { count });
  }
  const { data: gone } = await from(sb, kind).delete().eq("id", id).select("*").throwOnError();
  const photoColumn = PHOTO_COLUMN[kind];
  if (photoColumn) for (const r of (gone ?? []) as Row[]) await removeFile(sb, r[photoColumn]);
  return done(sb);
});
