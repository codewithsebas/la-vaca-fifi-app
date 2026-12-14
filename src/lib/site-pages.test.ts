import { describe, expect, it } from "vitest";
import { PAGES, explorePages } from "@/lib/site-pages";
import type { MenuItem, SiteHighlight } from "@/lib/site-content";

const dish = { id: "1", categoryId: "c", name: "Trucha", description: "", price: 1, photo: null, visible: true } satisfies MenuItem;
const highlight = (section: SiteHighlight["section"]): SiteHighlight => ({
  id: section,
  section,
  title: "x",
  description: "",
  photo: null,
  photoAlt: "",
  visible: true,
});
const paths = (...args: Parameters<typeof explorePages>) => explorePages(...args).map((p) => p.path);

describe("páginas del sitio", () => {
  it("el menú y la guía de Murillo solo existen con contenido publicado", () => {
    expect(paths({ highlights: [], menuItems: [] })).toEqual(["/cabanas", "/restaurante", "/como-llegar"]);
    expect(paths({ highlights: [highlight("natural")], menuItems: [] })).not.toContain("/que-hacer-en-murillo");
    expect(paths({ highlights: [highlight("place")], menuItems: [dish] })).toEqual([
      "/cabanas",
      "/restaurante",
      "/menu",
      "/que-hacer-en-murillo",
      "/como-llegar",
    ]);
  });

  it("cada página tiene dirección, título y descripción propios, y caben en Google", () => {
    const all = Object.values(PAGES);
    for (const key of ["path", "label", "title", "description"] as const) expect(new Set(all.map((p) => p[key])).size).toBe(all.length);
    for (const p of all) {
      expect(`${p.title} | La Vaca Fifí`.length).toBeLessThanOrEqual(60);
      expect(p.description.length).toBeLessThanOrEqual(160);
    }
  });
});
