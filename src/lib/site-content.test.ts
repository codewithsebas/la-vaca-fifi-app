import { describe, expect, it } from "vitest";
import { DEFAULT_LISTS, cleanOrder, menuOf, parseItem, publicLists, withLists, type SiteLists } from "@/lib/site-content";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("validación de cada elemento", () => {
  it("limpia los textos y conserva solo los campos conocidos", () => {
    const r = parseItem("highlights", {
      section: "place",
      title: "  Cascada   del Silencio ",
      description: " Una caída\n\n\n\nde agua ",
      photoAlt: "",
      extra: 1,
    });
    expect(r).toEqual({ fields: { section: "place", title: "Cascada del Silencio", description: "Una caída\n\nde agua", photoAlt: "", visible: true } });
  });

  it("exige título y una sección que exista", () => {
    const r = parseItem("highlights", { section: "otra", title: " " });
    expect("errors" in r && Object.keys(r.errors).sort()).toEqual(["section", "title"]);
  });

  it("un plato necesita categoría y un precio entero mayor que cero", () => {
    const ok = { categoryId: A, name: "Calentado", price: 18000 };
    expect("fields" in parseItem("menuItems", ok)).toBe(true);
    for (const price of [0, -1, 12.5, "abc", undefined, 99_000_000]) {
      const r = parseItem("menuItems", { ...ok, price });
      expect("errors" in r && r.errors.price, String(price)).toBeTruthy();
    }
    const r = parseItem("menuItems", { ...ok, categoryId: "x" });
    expect("errors" in r && r.errors.categoryId).toBeTruthy();
  });

  it("una pregunta sin respuesta se guarda, pero no se publica", () => {
    const pending = { question: "¿Cómo está la carretera para llegar?", answer: " " };
    const r = parseItem("faqs", { ...pending, visible: true });
    expect("errors" in r && r.errors.answer).toContain("antes de publicarla");
    expect("fields" in parseItem("faqs", { ...pending, visible: false })).toBe(true);
  });

  it("no acepta textos más largos que la columna", () => {
    const r = parseItem("gallery", { alt: "x".repeat(161) });
    expect("errors" in r && r.errors.alt).toContain("160");
  });
});

describe("orden", () => {
  it("acepta ids válidos sin repetir", () => {
    expect(cleanOrder([B, A])).toEqual([B, A]);
    for (const bad of [null, [], [A, A], [A, "x"], [A, 3]]) expect(cleanOrder(bad)).toBeNull();
  });
});

describe("lo que ve el visitante", () => {
  const cat = (id: string, visible = true) => ({ id, name: id, description: "", visible });
  const dish = (id: string, categoryId: string, visible = true) => ({ id, categoryId, name: id, description: "", price: 1000, photo: null, visible });
  const lists: SiteLists = {
    ...DEFAULT_LISTS,
    gallery: [
      { id: "g1", photo: "/a.jpg", alt: "", visible: true },
      { id: "g2", photo: "/b.jpg", alt: "", visible: false },
    ],
    menuCategories: [cat("c1"), cat("c2", false), cat("c3"), cat("c4")],
    menuItems: [dish("p1", "c1"), dish("p2", "c1", false), dish("p3", "c2"), dish("p4", "c4", false)],
    faqs: [
      { id: "f1", question: "a", answer: "sí", visible: true },
      { id: "f2", question: "b", answer: "", visible: true },
      { id: "f3", question: "c", answer: "sí", visible: false },
    ],
  };

  it("oculta lo apagado, las categorías sin platos y las preguntas sin respuesta", () => {
    const p = publicLists(lists);
    expect(p.gallery.map((g) => g.id)).toEqual(["g1"]);
    expect(p.faqs.map((f) => f.id)).toEqual(["f1"]);
    expect(menuOf(p).map((m) => [m.category.id, m.items.map((i) => i.id)])).toEqual([["c1", ["p1"]]]);
  });

  it("una copia guardada antes de existir las listas queda con listas vacías", () => {
    expect(withLists({ version: 1 } as object)).toMatchObject({ version: 1, gallery: [], menuItems: [], faqs: [] });
  });
});
