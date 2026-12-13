"use client";

// Contenido de la portada que se administra por elementos: naturaleza, experiencias y lugares de Murillo, galería de fotos, menú
// del restaurante y preguntas frecuentes. Cada cambio se publica al instante (no usa la barra de guardado) y necesita conexión.
import Image from "next/image";
import { useRef, useState, type DragEvent, type ReactNode } from "react";
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  CheckIcon,
  CompassIcon,
  EyeIcon,
  EyeOffIcon,
  FileTextIcon,
  HomeIcon,
  ImageIcon,
  InfoIcon,
  ListIcon,
  PencilIcon,
  PinIcon,
  PlusIcon,
  TrashIcon,
  UploadIcon,
} from "@/components/ui/icons";
import { api } from "@/lib/client/api";
import { resizeImage, type Crop } from "@/lib/client/image-resize";
import { isMockApi } from "@/lib/config";
import { cop, plural } from "@/lib/format";
import {
  CONTENT_LIMITS,
  parseItem,
  type HighlightSection,
  type ListKind,
  type MenuCategory,
  type SiteFaq,
  type SiteHighlight,
  type SiteLists,
} from "@/lib/site-content";
import type { SiteContent } from "@/lib/site";
import type { ApiResult } from "@/lib/types";
import { Combobox } from "@/components/ui/combobox";
import { useAdmin } from "@/components/admin/context";
import { PhotoCropper } from "@/components/admin/photo-cropper";
import { adminInput } from "@/components/admin/shared";
import {
  Badge,
  Button,
  Callout,
  Card,
  CardHeader,
  EmptyState,
  Field,
  FieldError,
  IconButton,
  Modal,
  ModalPresence,
  MoneyInput,
  Spinner,
  Switch,
} from "@/components/admin/ui";

type Item<K extends ListKind> = SiteLists[K][number];
type Draft = Record<string, unknown> & { id: string; visible: boolean; photo?: string | null };

const ERRORS: Record<string, string> = {
  NEEDS_CONNECTION: "Necesitas conexión para cambiar el contenido del sitio.",
  TOO_LARGE: "La imagen pesa demasiado (máximo 5 MB).",
  UNSUPPORTED_TYPE: "Formato no compatible. Usa JPG, PNG o WebP.",
  CATEGORY_NOT_EMPTY: "Esta categoría tiene platos: muévelos o elimínalos primero.",
  NOT_AVAILABLE_IN_MOCK: "La subida de imágenes no está disponible en modo simulado.",
};
const errorOf = (r: ApiResult<unknown>) => ERRORS[(r.data as { error?: string } | null)?.error ?? ""] ?? "No se pudo guardar el cambio. Inténtalo de nuevo.";

const extOf = (b: Blob) => (b.type === "image/webp" ? "webp" : "jpg");

// Aplica cada operación: muestra el cambio de una vez, publica y deja lo que respondió el servidor (o deshace si falló).
function useLists() {
  const { data, setData, toast, onAuthError } = useAdmin();
  const [busy, setBusy] = useState(false);
  const site = data.site;
  const put = (next: SiteContent) => setData((d) => ({ ...d, site: next }));

  async function run(call: () => Promise<ApiResult<SiteContent>>, ok: string, optimistic?: Partial<SiteLists>) {
    const before = site;
    setBusy(true);
    if (optimistic) put({ ...site, ...optimistic });
    try {
      const r = await call();
      if (r.status === 401 || r.status === 403) {
        onAuthError();
        return false;
      }
      if (r.status !== 200 || !r.data) {
        if (optimistic) put(before);
        toast(errorOf(r), "error");
        return false;
      }
      put(r.data);
      if (ok) toast(ok);
      return true;
    } catch {
      if (optimistic) put(before);
      toast("Error de conexión. Inténtalo de nuevo.", "error");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const toggle = <K extends ListKind>(kind: K, item: Item<K>, name: string) =>
    run(
      () => api.admin.content.save(kind, { ...item, visible: !item.visible }),
      item.visible ? `«${name}» ya no se ve en el sitio` : `«${name}» ya se ve en el sitio`,
      {
        [kind]: (site[kind] as Item<K>[]).map((x) => (x.id === item.id ? { ...x, visible: !x.visible } : x)),
      },
    );

  // `group`: los elementos que se ordenan entre sí (una sección, una categoría o toda la lista).
  const reorder = <K extends ListKind>(kind: K, group: Item<K>[], a: number, b: number) => {
    if (b < 0 || b >= group.length || a === b) return;
    const next = [...group];
    next.splice(b, 0, ...next.splice(a, 1));
    const ids = new Set(next.map((x) => x.id));
    void run(
      () =>
        api.admin.content.reorder(
          kind,
          next.map((x) => x.id),
        ),
      "Orden actualizado",
      {
        [kind]: [...(site[kind] as Item<K>[]).filter((x) => !ids.has(x.id)), ...next],
      },
    );
  };

  return { site, busy, run, put, toggle, reorder };
}

function Notice({ children }: { children?: ReactNode }) {
  return (
    <Callout>
      Cada cambio se publica <strong>al instante</strong>. Ocultar un elemento lo quita del sitio sin borrarlo.
      {children}
      {isMockApi && <strong> En modo simulado se guarda solo en este navegador y sin fotos.</strong>}
    </Callout>
  );
}

/* ───────────── Fila de una lista ───────────── */

function ItemRow({
  name,
  text,
  photo,
  noPhoto = false,
  badges,
  visible,
  busy,
  first,
  last,
  onToggle,
  onUp,
  onDown,
  onEdit,
  onRemove,
}: {
  name: string;
  text?: string;
  photo?: string | null;
  noPhoto?: boolean; // la lista no lleva fotos (preguntas)
  badges?: ReactNode;
  visible: boolean;
  busy: boolean;
  first: boolean;
  last: boolean;
  onToggle: () => void;
  onUp: () => void;
  onDown: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <li className={`flex items-center gap-3 px-3 py-2.5 max-sm:flex-wrap sm:px-4 ${visible ? "" : "bg-ink/4"}`}>
      {!noPhoto && (
        <span
          className={`relative grid size-14 flex-none place-items-center overflow-hidden rounded-ui bg-panel text-ink-subtle ${visible ? "" : "opacity-50"}`}
        >
          {photo ? <Image src={photo} alt="" fill sizes="56px" className="object-cover" /> : <ImageIcon size={20} />}
        </span>
      )}
      <div className={`min-w-0 flex-1 ${visible ? "" : "opacity-60"}`}>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[14px] font-semibold text-ink">
          <span className="min-w-0 truncate">{name}</span>
          {badges}
          {!visible && <Badge>Oculto</Badge>}
        </p>
        {text && <p className="line-clamp-2 text-[12.5px] text-ink-muted">{text}</p>}
      </div>
      <div className="ml-auto flex flex-none items-center gap-0.5">
        <IconButton label={visible ? `Ocultar «${name}»` : `Mostrar «${name}»`} size="sm" disabled={busy} onClick={onToggle} aria-pressed={!visible}>
          {visible ? <EyeIcon size={16} /> : <EyeOffIcon size={16} />}
        </IconButton>
        <IconButton label={`Subir «${name}»`} size="sm" disabled={busy || first} onClick={onUp}>
          <ArrowUpIcon size={15} />
        </IconButton>
        <IconButton label={`Bajar «${name}»`} size="sm" disabled={busy || last} onClick={onDown}>
          <ArrowDownIcon size={15} />
        </IconButton>
        <IconButton label={`Editar «${name}»`} size="sm" disabled={busy} onClick={onEdit}>
          <PencilIcon size={15} />
        </IconButton>
        <IconButton label={`Eliminar «${name}»`} size="sm" variant="danger-ghost" disabled={busy} onClick={onRemove}>
          <TrashIcon size={15} />
        </IconButton>
      </div>
    </li>
  );
}

const ROWS = "flex flex-col divide-y divide-line overflow-hidden rounded-ui bg-canvas/60";

/* ───────────── Editor ───────────── */

type TextDef = { key: string; label: string; max: number; rows?: number; hint?: string; placeholder?: string };
type PhotoDef = { aspect: string; hint: string; min: readonly [number, number] };
type EditorDef = {
  kind: ListKind;
  noun: string; // «Nuevo lugar»
  isNew: boolean;
  draft: Draft;
  fields: TextDef[];
  photo?: PhotoDef;
  visible: string; // qué significa el interruptor
  price?: boolean;
  categories?: MenuCategory[];
};

function ItemEditor({ def, onClose }: { def: EditorDef; onClose: () => void }) {
  const { setData, toast, onAuthError } = useAdmin();
  const [d, setD] = useState<Draft>(def.draft);
  const [file, setFile] = useState<{ blob: Blob; url: string } | null>(null);
  const [cropping, setCropping] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }) as Draft);
  const text = (k: string) => String(d[k] ?? "");
  const shown = file?.url ?? d.photo ?? null;

  function pick(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) return setErrors((e) => ({ ...e, photo: "Elige una imagen JPG, PNG o WebP." }));
    setErrors((e) => ({ ...e, photo: "" }));
    setCropping(f);
  }
  async function crop(source: File, region: Crop, size: { width: number; height: number }) {
    try {
      const blob = await resizeImage(source, { crop: region, size });
      if (file) URL.revokeObjectURL(file.url);
      setFile({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setErrors((e) => ({ ...e, photo: "No se pudo leer la imagen. Prueba con otra en JPG, PNG o WebP." }));
    }
  }

  async function save() {
    const parsed = parseItem(def.kind, d);
    if ("errors" in parsed) return setErrors(parsed.errors);
    setBusy(true);
    setErrors({});
    try {
      const r = await api.admin.content.save(def.kind, d, {
        file: file?.blob,
        fileName: file ? `foto.${extOf(file.blob)}` : undefined,
        removePhoto: !file && d.photo === null,
      });
      if (r.status === 401 || r.status === 403) return onAuthError();
      if (r.status === 200 && r.data) {
        const site = r.data;
        setData((x) => ({ ...x, site }));
        toast(def.isNew ? "Agregado al sitio" : "Cambios publicados");
        if (file) URL.revokeObjectURL(file.url);
        return onClose();
      }
      setErrors((r.data as { fields?: Record<string, string> } | null)?.fields ?? { form: errorOf(r) });
    } catch {
      setErrors({ form: "Error de conexión. Inténtalo de nuevo." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Modal onClose={onClose} labelledBy="ci-title" initialFocus="[data-autofocus]" className="m-auto w-[calc(100%-32px)] max-w-[760px] rounded-ui p-0">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className={`grid grid-cols-1 gap-5 p-5 sm:p-6 ${def.photo ? "md:grid-cols-[minmax(0,1fr)_250px]" : ""}`}>
            <div className="flex min-w-0 flex-col gap-4">
              <h2 id="ci-title" className="text-[18px] font-bold tracking-[-0.02em] text-ink">
                {def.noun}
              </h2>
              {def.categories && (
                <Field label="Categoría" error={errors.categoryId}>
                  {(p) => (
                    <Combobox
                      id={p.id}
                      describedBy={p["aria-describedby"]}
                      invalid={!!p["aria-invalid"]}
                      value={text("categoryId")}
                      onChange={(v) => set({ categoryId: v })}
                      searchable={false}
                      options={def.categories!.map((c) => ({ value: c.id, label: c.name }))}
                    />
                  )}
                </Field>
              )}
              {def.fields.map((f, i) => {
                const v = text(f.key);
                const hint = [f.hint, v.length >= f.max * 0.8 ? `${v.length}/${f.max}` : ""].filter(Boolean).join(" · ") || undefined;
                return (
                  <Field key={f.key} label={f.label} error={errors[f.key]} hint={hint}>
                    {(p) =>
                      f.rows ? (
                        <textarea
                          {...p}
                          rows={f.rows}
                          maxLength={f.max}
                          value={v}
                          placeholder={f.placeholder}
                          onChange={(e) => set({ [f.key]: e.target.value })}
                          className={`${adminInput} resize-y leading-relaxed`}
                        />
                      ) : (
                        <input
                          {...p}
                          data-autofocus={i === 0 ? "" : undefined}
                          type="text"
                          maxLength={f.max}
                          value={v}
                          placeholder={f.placeholder}
                          onChange={(e) => set({ [f.key]: e.target.value })}
                          className={adminInput}
                        />
                      )
                    }
                  </Field>
                );
              })}
              {def.price && (
                <Field label="Precio" error={errors.price}>
                  {(p) => (
                    <MoneyInput
                      id={p.id}
                      describedBy={p["aria-describedby"]}
                      invalid={!!p["aria-invalid"]}
                      value={Number(d.price) || 0}
                      onChange={(v) => set({ price: v })}
                    />
                  )}
                </Field>
              )}
              <Switch checked={d.visible} onChange={(v) => set({ visible: v })} label="Visible en el sitio" description={def.visible} />
              {errors.form && (
                <Callout tone="error" role="alert">
                  {errors.form}
                </Callout>
              )}
            </div>

            {def.photo && (
              <div className="flex flex-col gap-2 md:pt-10">
                <p className="text-[13px] font-semibold text-ink">Foto</p>
                <div
                  className="relative overflow-hidden rounded-ui bg-canvas"
                  style={{ aspectRatio: def.photo.aspect }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    pick(e.dataTransfer.files[0]);
                  }}
                >
                  {shown ? (
                    <Image src={shown} alt="" fill sizes="250px" unoptimized={!!file} className="object-cover" />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-4 text-center text-ink-muted">
                      <ImageIcon size={26} className="opacity-60" />
                      <span className="text-[13px] font-semibold">Sin foto</span>
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" icon={<UploadIcon size={15} />} onClick={() => input.current?.click()} className="flex-1">
                    {shown ? "Cambiar foto" : "Elegir foto"}
                  </Button>
                  {shown && (
                    <IconButton
                      label="Quitar la foto"
                      size="sm"
                      variant="danger-ghost"
                      onClick={() => {
                        setFile(null);
                        set({ photo: null });
                      }}
                    >
                      <TrashIcon size={16} />
                    </IconButton>
                  )}
                </div>
                <p className="text-[12px] leading-snug text-ink-muted">{`${def.photo.hint}, mínimo ${def.photo.min[0]} × ${def.photo.min[1]} px. Usa una foto propia o con permiso de quien la tomó.`}</p>
                {errors.photo && <FieldError>{errors.photo}</FieldError>}
                <input
                  ref={input}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(e) => {
                    pick(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </div>
            )}
          </div>
          <div className="sticky bottom-0 z-10 flex flex-col-reverse gap-2 rounded-b-ui border-t border-line bg-[color-mix(in_srgb,var(--color-canvas)_70%,var(--color-paper))] px-5 py-3.5 sm:flex-row sm:justify-end sm:px-6">
            <Button onClick={onClose}>Cancelar</Button>
            <Button type="submit" variant="primary" loading={busy} icon={<CheckIcon size={14} />}>
              {def.isNew ? "Agregar" : "Guardar cambios"}
            </Button>
          </div>
        </form>
      </Modal>
      <ModalPresence>
        {cropping && def.photo && (
          <PhotoCropper
            key={`${cropping.name}:${cropping.lastModified}`}
            file={cropping}
            title={text("title") || text("name") || def.noun}
            aspect={def.photo.aspect}
            hint={def.photo.hint}
            min={def.photo.min}
            confirmLabel="Usar esta foto"
            onCancel={() => setCropping(null)}
            onChooseOther={() => {
              setCropping(null);
              input.current?.click();
            }}
            onConfirm={(region, size) => {
              const source = cropping;
              setCropping(null);
              void crop(source, region, size);
            }}
          />
        )}
      </ModalPresence>
    </>
  );
}

/* ───────────── Murillo: naturaleza, experiencias y lugares ───────────── */

const SECTIONS: { id: HighlightSection; zone: string; title: string; noun: [string, string]; subtitle: string; icon: ReactNode }[] = [
  {
    id: "natural",
    zone: "naturaleza",
    title: "Atractivos naturales",
    noun: ["Nuevo atractivo", "Editar atractivo"],
    subtitle: "Sección «La montaña empieza en tu balcón». El primero se ve más grande.",
    icon: <HomeIcon size={18} />,
  },
  {
    id: "experience",
    zone: "experiencias",
    title: "Experiencias",
    noun: ["Nueva experiencia", "Editar experiencia"],
    subtitle: "Sección «Experiencias que puedes vivir en Murillo».",
    icon: <CompassIcon size={18} />,
  },
  {
    id: "place",
    zone: "lugares",
    title: "Lugares que visitar",
    noun: ["Nuevo lugar", "Editar lugar"],
    subtitle: "Sección «Descubre los lugares que hacen especial a Murillo».",
    icon: <PinIcon size={18} />,
  },
];
const HIGHLIGHT_PHOTO: PhotoDef = { aspect: "4/3", hint: "Horizontal 4:3", min: [1200, 900] };

export function HighlightsManager() {
  const { ask } = useAdmin();
  const { site, busy, toggle, reorder } = useLists();
  const [editing, setEditing] = useState<EditorDef | null>(null);
  const edit = (section: HighlightSection, item?: SiteHighlight) => {
    const s = SECTIONS.find((x) => x.id === section)!;
    const l = CONTENT_LIMITS.highlights;
    setEditing({
      kind: "highlights",
      isNew: !item,
      noun: s.noun[item ? 1 : 0],
      draft: item ? { ...item } : { id: crypto.randomUUID(), section, title: "", description: "", photo: null, photoAlt: "", visible: true },
      photo: HIGHLIGHT_PHOTO,
      visible: "Si lo apagas, queda guardado pero no se muestra.",
      fields: [
        { key: "title", label: "Título", max: l.title, placeholder: section === "place" ? "Ej. Cascada del Silencio" : undefined },
        { key: "description", label: "Descripción", max: l.description, rows: 4, hint: "Qué se ve, qué tan lejos queda y qué llevar." },
        {
          key: "photoAlt",
          label: "Descripción de la foto",
          max: l.photoAlt,
          hint: "La leen Google y quienes no ven la imagen. Ej. «Cascada del Silencio en Murillo, Tolima».",
        },
      ],
    });
  };

  return (
    <>
      <Notice> Mientras un elemento no tenga foto, el sitio muestra un paisaje dibujado.</Notice>
      {SECTIONS.map((s) => {
        const list = site.highlights.filter((h) => h.section === s.id);
        const missing = list.filter((h) => !h.photo).length;
        return (
          <div key={s.id} data-zone={s.zone}>
            <Card aria-labelledby={`hl-${s.id}`} className="flex flex-col gap-4 p-4 sm:p-5">
              <CardHeader
                id={`hl-${s.id}`}
                icon={s.icon}
                title={s.title}
                subtitle={`${s.subtitle}${missing ? ` ${plural(missing, "foto por subir", "fotos por subir")}.` : ""}`}
                actions={
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<PlusIcon size={15} />}
                    disabled={list.length >= CONTENT_LIMITS.highlights.max}
                    onClick={() => edit(s.id)}
                  >
                    Agregar
                  </Button>
                }
              />
              {list.length ? (
                <ul className={ROWS}>
                  {list.map((h, i) => (
                    <ItemRow
                      key={h.id}
                      name={h.title}
                      text={h.description}
                      photo={h.photo}
                      badges={!h.photo && <Badge tone="warning">Falta foto</Badge>}
                      visible={h.visible}
                      busy={busy}
                      first={i === 0}
                      last={i === list.length - 1}
                      onToggle={() => void toggle("highlights", h, h.title)}
                      onUp={() => reorder("highlights", list, i, i - 1)}
                      onDown={() => reorder("highlights", list, i, i + 1)}
                      onEdit={() => edit(s.id, h)}
                      onRemove={() =>
                        ask({
                          title: "Eliminar del sitio",
                          text: `«${h.title}» y su foto se eliminan. Si solo quieres quitarlo por un tiempo, mejor ocúltalo.`,
                          okLabel: "Eliminar",
                          danger: true,
                          done: "Eliminado",
                          run: () => api.admin.content.remove("highlights", h.id),
                        })
                      }
                    />
                  ))}
                </ul>
              ) : (
                <EmptyState compact icon={s.icon} title="Nada por aquí todavía" text="Esta sección no aparece en el sitio hasta que agregues algo." />
              )}
            </Card>
          </div>
        );
      })}
      <ModalPresence>{editing && <ItemEditor key={editing.draft.id} def={editing} onClose={() => setEditing(null)} />}</ModalPresence>
    </>
  );
}

/* ───────────── Galería ───────────── */

export function GalleryManager() {
  const { ask, toast, onAuthError } = useAdmin();
  const { site, busy, put, toggle, reorder } = useLists();
  const [queue, setQueue] = useState<{ done: number; total: number } | null>(null);
  const [over, setOver] = useState(false);
  const [dragged, setDragged] = useState<number | null>(null);
  const [editing, setEditing] = useState<EditorDef | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = site.gallery;
  const { max } = CONTENT_LIMITS.gallery;
  const locked = busy || !!queue;

  // Varias a la vez: se optimizan en el navegador y se suben una por una, en el orden elegido.
  async function upload(files: File[]) {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (!images.length) return files.length ? toast("Elige imágenes JPG, PNG o WebP.", "error") : undefined;
    const room = images.slice(0, Math.max(0, max - list.length));
    const failed: string[] = images.slice(room.length).map((f) => f.name);
    let reason = failed.length ? `la galería admite hasta ${max}` : "";
    let ok = 0;
    for (const [i, f] of room.entries()) {
      setQueue({ done: i, total: room.length });
      try {
        const blob = await resizeImage(f, { maxSide: 2000 });
        const r = await api.admin.content.save("gallery", { id: crypto.randomUUID(), alt: "", visible: true }, { file: blob, fileName: `foto.${extOf(blob)}` });
        if (r.status === 401 || r.status === 403) {
          setQueue(null);
          return onAuthError();
        }
        if (r.status !== 200 || !r.data) {
          reason = errorOf(r);
          throw new Error();
        }
        put(r.data);
        ok++;
      } catch {
        failed.push(f.name);
      }
    }
    setQueue(null);
    if (failed.length)
      toast(
        `${plural(ok, "foto publicada", "fotos publicadas")}; ${plural(failed.length, "no se pudo subir", "no se pudieron subir")}${reason ? `: ${reason}` : ""}`,
        "error",
      );
    else toast(plural(ok, "foto publicada", "fotos publicadas"));
  }

  const dropFiles = {
    onDragOver: (e: DragEvent) => {
      if (dragged !== null || !e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => {
      if (dragged !== null) return;
      e.preventDefault();
      setOver(false);
      if (!locked) void upload([...e.dataTransfer.files]);
    },
  };

  return (
    <>
      <Notice> Arrastra una foto para cambiarla de lugar, o usa las flechas.</Notice>
      <div data-zone="finca">
        <Card aria-labelledby="gl-title" className={`flex flex-col gap-4 p-4 sm:p-5 ${over ? "ring-4 ring-focus/15" : ""}`} {...dropFiles}>
          <CardHeader
            id="gl-title"
            icon={<ImageIcon size={18} />}
            title="Fotos de «Aquí se descansa en familia»"
            subtitle={`${plural(list.length, "foto", "fotos")} de ${max} · ${list.filter((g) => g.visible).length} visibles en el carrusel`}
            actions={
              <Button
                variant="primary"
                size="sm"
                icon={queue ? <Spinner size={14} /> : <UploadIcon size={15} />}
                disabled={locked || list.length >= max}
                onClick={() => input.current?.click()}
              >
                {queue ? `Subiendo ${queue.done + 1} de ${queue.total}…` : "Subir fotos"}
              </Button>
            }
          />
          <input
            ref={input}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="gallery-files"
            onChange={(e) => {
              void upload([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
          {list.length ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,170px),1fr))] gap-3">
              {list.map((g, i) => {
                const name = g.alt || `Foto ${i + 1}`;
                return (
                  <li
                    key={g.id}
                    draggable={!locked}
                    onDragStart={() => setDragged(i)}
                    onDragEnd={() => setDragged(null)}
                    onDragOver={(e) => dragged !== null && e.preventDefault()}
                    onDrop={(e) => {
                      if (dragged === null) return;
                      e.preventDefault();
                      reorder("gallery", list, dragged, i);
                      setDragged(null);
                    }}
                    className={`flex flex-col overflow-hidden rounded-ui bg-canvas/60 transition-opacity ${dragged === i ? "opacity-40" : ""}`}
                  >
                    <div className="relative aspect-4/3 cursor-grab bg-canvas">
                      <Image src={g.photo} alt={name} fill sizes="200px" draggable={false} className={`object-cover ${g.visible ? "" : "opacity-40"}`} />
                      {!g.visible && <Badge className="absolute top-2 left-2 shadow-panel">Oculta</Badge>}
                    </div>
                    <p className={`line-clamp-2 min-h-[2.6em] px-3 pt-2 text-[12.5px] leading-[1.3] ${g.alt ? "text-ink" : "text-ink-subtle"}`}>
                      {g.alt || "Sin descripción"}
                    </p>
                    <div className="flex items-center justify-between px-1.5 pt-1 pb-1.5">
                      <span className="flex">
                        <IconButton label={`Mover «${name}» antes`} size="sm" disabled={locked || i === 0} onClick={() => reorder("gallery", list, i, i - 1)}>
                          <ArrowLeftIcon size={14} />
                        </IconButton>
                        <IconButton
                          label={`Mover «${name}» después`}
                          size="sm"
                          disabled={locked || i === list.length - 1}
                          onClick={() => reorder("gallery", list, i, i + 1)}
                        >
                          <ArrowRightIcon size={14} />
                        </IconButton>
                      </span>
                      <span className="flex">
                        <IconButton
                          label={g.visible ? `Ocultar «${name}»` : `Mostrar «${name}»`}
                          size="sm"
                          disabled={locked}
                          aria-pressed={!g.visible}
                          onClick={() => void toggle("gallery", g, name)}
                        >
                          {g.visible ? <EyeIcon size={15} /> : <EyeOffIcon size={15} />}
                        </IconButton>
                        <IconButton
                          label={`Describir «${name}»`}
                          size="sm"
                          disabled={locked}
                          onClick={() =>
                            setEditing({
                              kind: "gallery",
                              isNew: false,
                              noun: "Descripción de la foto",
                              draft: { ...g },
                              visible: "Si la apagas, queda guardada pero no sale en el carrusel.",
                              fields: [
                                {
                                  key: "alt",
                                  label: "Qué se ve en la foto",
                                  max: CONTENT_LIMITS.gallery.alt,
                                  hint: "Va como pie de foto; también la leen Google y quienes no ven la imagen.",
                                  placeholder: "Ej. Niños en el parque infantil de La Vaca Fifí",
                                },
                              ],
                            })
                          }
                        >
                          <PencilIcon size={14} />
                        </IconButton>
                        <IconButton
                          label={`Eliminar «${name}»`}
                          size="sm"
                          variant="danger-ghost"
                          disabled={locked}
                          onClick={() =>
                            ask({
                              title: "Eliminar foto",
                              text: "Se quita de la galería y del sitio. Si solo quieres quitarla por un tiempo, mejor ocúltala.",
                              okLabel: "Eliminar",
                              danger: true,
                              done: "Foto eliminada",
                              run: () => api.admin.content.remove("gallery", g.id),
                            })
                          }
                        >
                          <TrashIcon size={14} />
                        </IconButton>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              icon={<ImageIcon size={18} />}
              title="Aún no hay fotos"
              text="Sube varias a la vez: se optimizan solas. Sin fotos, la sección no aparece en el sitio."
              action={
                <Button variant="primary" icon={<UploadIcon size={15} />} onClick={() => input.current?.click()}>
                  Subir fotos
                </Button>
              }
            />
          )}
        </Card>
      </div>
      <ModalPresence>{editing && <ItemEditor key={editing.draft.id} def={editing} onClose={() => setEditing(null)} />}</ModalPresence>
    </>
  );
}

/* ───────────── Menú del restaurante ───────────── */

const DISH_PHOTO: PhotoDef = { aspect: "1/1", hint: "Cuadrada", min: [600, 600] };

export function MenuManager() {
  const { ask } = useAdmin();
  const { site, busy, toggle, reorder } = useLists();
  const [editing, setEditing] = useState<EditorDef | null>(null);
  const { menuCategories: categories, menuItems: items } = site;
  const editCategory = (c?: MenuCategory) =>
    setEditing({
      kind: "menuCategories",
      isNew: !c,
      noun: c ? "Editar categoría" : "Nueva categoría",
      draft: c ? { ...c } : { id: crypto.randomUUID(), name: "", description: "", visible: true },
      visible: "Si la apagas, sus platos tampoco se muestran.",
      fields: [
        { key: "name", label: "Nombre", max: CONTENT_LIMITS.menuCategories.name, placeholder: "Ej. Desayunos" },
        { key: "description", label: "Descripción (opcional)", max: CONTENT_LIMITS.menuCategories.description, placeholder: "Ej. De 7:00 a 11:00 a. m." },
      ],
    });
  const editItem = (categoryId: string, i?: SiteLists["menuItems"][number]) =>
    setEditing({
      kind: "menuItems",
      isNew: !i,
      noun: i ? "Editar plato" : "Nuevo plato",
      draft: i ? { ...i } : { id: crypto.randomUUID(), categoryId, name: "", description: "", price: 0, photo: null, visible: true },
      photo: DISH_PHOTO,
      price: true,
      categories,
      visible: "Apágalo cuando no haya: queda guardado para volver a mostrarlo.",
      fields: [
        { key: "name", label: "Nombre del plato", max: CONTENT_LIMITS.menuItems.name },
        { key: "description", label: "Descripción", max: CONTENT_LIMITS.menuItems.description, rows: 3, hint: "Qué trae y con qué se acompaña." },
      ],
    });

  return (
    <>
      <Notice> Una categoría sin platos visibles no aparece en el sitio.</Notice>
      <div data-zone="menu" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-ink-muted">{`${plural(categories.length, "categoría", "categorías")} · ${plural(items.length, "plato", "platos")}`}</p>
          <Button icon={<PlusIcon size={15} />} disabled={categories.length >= CONTENT_LIMITS.menuCategories.max} onClick={() => editCategory()}>
            Nueva categoría
          </Button>
        </div>
        {categories.map((c, ci) => {
          const list = items.filter((i) => i.categoryId === c.id);
          return (
            <Card key={c.id} aria-labelledby={`mn-${c.id}`} className={`flex flex-col gap-4 p-4 sm:p-5 ${c.visible ? "" : "opacity-80"}`}>
              <CardHeader
                id={`mn-${c.id}`}
                icon={<ListIcon size={18} />}
                title={
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {c.name}
                    {!c.visible && <Badge>Oculta</Badge>}
                  </span>
                }
                subtitle={c.description || plural(list.length, "plato", "platos")}
                actions={
                  <>
                    <span className="flex">
                      <IconButton
                        label={c.visible ? `Ocultar la categoría «${c.name}»` : `Mostrar la categoría «${c.name}»`}
                        size="sm"
                        disabled={busy}
                        aria-pressed={!c.visible}
                        onClick={() => void toggle("menuCategories", c, c.name)}
                      >
                        {c.visible ? <EyeIcon size={16} /> : <EyeOffIcon size={16} />}
                      </IconButton>
                      <IconButton
                        label={`Subir la categoría «${c.name}»`}
                        size="sm"
                        disabled={busy || ci === 0}
                        onClick={() => reorder("menuCategories", categories, ci, ci - 1)}
                      >
                        <ArrowUpIcon size={15} />
                      </IconButton>
                      <IconButton
                        label={`Bajar la categoría «${c.name}»`}
                        size="sm"
                        disabled={busy || ci === categories.length - 1}
                        onClick={() => reorder("menuCategories", categories, ci, ci + 1)}
                      >
                        <ArrowDownIcon size={15} />
                      </IconButton>
                      <IconButton label={`Editar la categoría «${c.name}»`} size="sm" disabled={busy} onClick={() => editCategory(c)}>
                        <PencilIcon size={15} />
                      </IconButton>
                      <IconButton
                        label={list.length ? `«${c.name}» tiene platos: muévelos o elimínalos para borrarla` : `Eliminar la categoría «${c.name}»`}
                        size="sm"
                        variant="danger-ghost"
                        disabled={busy || list.length > 0}
                        onClick={() =>
                          ask({
                            title: "Eliminar categoría",
                            text: `«${c.name}» se elimina del menú.`,
                            okLabel: "Eliminar",
                            danger: true,
                            done: "Categoría eliminada",
                            run: () => api.admin.content.remove("menuCategories", c.id),
                          })
                        }
                      >
                        <TrashIcon size={15} />
                      </IconButton>
                    </span>
                    <Button variant="primary" size="sm" icon={<PlusIcon size={15} />} onClick={() => editItem(c.id)}>
                      Nuevo plato
                    </Button>
                  </>
                }
              />
              {list.length ? (
                <ul className={ROWS}>
                  {list.map((m, i) => (
                    <ItemRow
                      key={m.id}
                      name={m.name}
                      text={m.description}
                      photo={m.photo}
                      badges={<span className="font-bold tabular-nums">{cop(m.price)}</span>}
                      visible={m.visible}
                      busy={busy}
                      first={i === 0}
                      last={i === list.length - 1}
                      onToggle={() => void toggle("menuItems", m, m.name)}
                      onUp={() => reorder("menuItems", list, i, i - 1)}
                      onDown={() => reorder("menuItems", list, i, i + 1)}
                      onEdit={() => editItem(c.id, m)}
                      onRemove={() =>
                        ask({
                          title: "Eliminar plato",
                          text: `«${m.name}» se elimina del menú. Si hoy no hay, mejor ocúltalo.`,
                          okLabel: "Eliminar",
                          danger: true,
                          done: "Plato eliminado",
                          run: () => api.admin.content.remove("menuItems", m.id),
                        })
                      }
                    />
                  ))}
                </ul>
              ) : (
                <p className="rounded-ui border border-dashed border-line-strong px-4 py-3 text-[13px] text-ink-muted">
                  Sin platos: esta categoría no se ve en el sitio.
                </p>
              )}
            </Card>
          );
        })}
        {!categories.length && (
          <EmptyState icon={<ListIcon size={18} />} title="El menú está vacío" text="Crea una categoría (Desayunos, Almuerzos, Café…) y agrégale platos." />
        )}
      </div>
      <ModalPresence>{editing && <ItemEditor key={editing.draft.id} def={editing} onClose={() => setEditing(null)} />}</ModalPresence>
    </>
  );
}

/* ───────────── Preguntas frecuentes ───────────── */

export function FaqManager() {
  const { ask, toast } = useAdmin();
  const { site, busy, toggle, reorder } = useLists();
  const [editing, setEditing] = useState<EditorDef | null>(null);
  const list = site.faqs;
  const pending = list.filter((f) => !f.answer).length;
  const edit = (f?: SiteFaq) =>
    setEditing({
      kind: "faqs",
      isNew: !f,
      noun: f ? "Editar pregunta" : "Nueva pregunta",
      draft: f ? { ...f, ...(!f.answer && { visible: true }) } : { id: crypto.randomUUID(), question: "", answer: "", visible: true },
      visible: "Solo se publica si tiene respuesta.",
      fields: [
        { key: "question", label: "Pregunta", max: CONTENT_LIMITS.faqs.question, placeholder: "Ej. ¿Hay desayuno?" },
        { key: "answer", label: "Respuesta", max: CONTENT_LIMITS.faqs.answer, rows: 5, hint: "Clara y con datos reales: también la puede mostrar Google." },
      ],
    });
  return (
    <>
      {pending > 0 && (
        <Callout tone="warning">
          {pending === 1 ? "Hay una pregunta sin respuesta" : `Hay ${pending} preguntas sin respuesta`}: no {pending === 1 ? "sale" : "salen"} en el sitio hasta
          que la escribas.
        </Callout>
      )}
      <Notice />
      <div data-zone="preguntas">
        <Card aria-labelledby="fq-title" className="flex flex-col gap-4 p-4 sm:p-5">
          <CardHeader
            id="fq-title"
            icon={<InfoIcon size={18} />}
            title="Preguntas frecuentes"
            subtitle={`${plural(list.length, "pregunta", "preguntas")}, en el orden en que se ven en el sitio.`}
            actions={
              <Button variant="primary" size="sm" icon={<PlusIcon size={15} />} disabled={list.length >= CONTENT_LIMITS.faqs.max} onClick={() => edit()}>
                Nueva pregunta
              </Button>
            }
          />
          {list.length ? (
            <ul className={ROWS}>
              {list.map((f, i) => (
                <ItemRow
                  key={f.id}
                  noPhoto
                  name={f.question}
                  text={f.answer || "Escribe la respuesta para poder publicarla."}
                  badges={!f.answer && <Badge tone="warning">Por responder</Badge>}
                  visible={f.visible}
                  busy={busy}
                  first={i === 0}
                  last={i === list.length - 1}
                  onToggle={() => {
                    if (!f.visible && !f.answer) {
                      toast("Escribe la respuesta antes de publicarla.", "error");
                      return edit(f);
                    }
                    void toggle("faqs", f, f.question);
                  }}
                  onUp={() => reorder("faqs", list, i, i - 1)}
                  onDown={() => reorder("faqs", list, i, i + 1)}
                  onEdit={() => edit(f)}
                  onRemove={() =>
                    ask({
                      title: "Eliminar pregunta",
                      text: `«${f.question}» y su respuesta se eliminan. Si solo quieres quitarla por un tiempo, mejor ocúltala.`,
                      okLabel: "Eliminar",
                      danger: true,
                      done: "Pregunta eliminada",
                      run: () => api.admin.content.remove("faqs", f.id),
                    })
                  }
                />
              ))}
            </ul>
          ) : (
            <EmptyState icon={<FileTextIcon size={18} />} title="Aún no hay preguntas" text="Agrega lo que más preguntan los huéspedes antes de reservar." />
          )}
        </Card>
      </div>
      <ModalPresence>{editing && <ItemEditor key={editing.draft.id} def={editing} onClose={() => setEditing(null)} />}</ModalPresence>
    </>
  );
}
