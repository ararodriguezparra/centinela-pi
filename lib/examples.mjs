import { classify } from "./rules.mjs";

export const exampleBrands = [
  {
    id: "vertice",
    name: "Vértice Norte",
    owner: "Taller Vértice Norte",
    classes: "18, 25",
    sellers: ["Tienda Vértice Norte"],
    example: true,
  },
  {
    id: "aurea",
    name: "Áurea Niebla",
    owner: "Casa Áurea Niebla",
    classes: "3",
    sellers: ["Áurea Directo"],
    example: true,
  },
  {
    id: "nomada",
    name: "Nómada Sur",
    owner: "Diseño Nómada Sur",
    classes: "18",
    sellers: ["Estudio Nómada Sur"],
    example: true,
  },
];
const samples = [
  [
    "vertice",
    "Mochila Vértice Norte réplica premium",
    "ML",
    "Mochila urbana de lona. Antes $1,200, ahora $250.",
    "Bazar Horizonte",
  ],
  [
    "aurea",
    "Perfume Áurea Niebla clon de 100 ml",
    "AM",
    "Fragancia floral en presentación de 100 ml.",
    "",
  ],
  [
    "nomada",
    "Bolsa tipo Nómada Sur de piel sintética",
    "ML",
    "Bolsa de hombro con cierre y dos compartimentos.",
    "",
  ],
  [
    "aurea",
    "Fragancia inspirada en Áurea Niebla",
    "AM",
    "Agua de perfume en atomizador de 50 ml.",
    "",
  ],
  [
    "vertice",
    "Cartera Vértice Norte de lona",
    "AM",
    "Cartera compacta con tarjetero interior.",
    "",
  ],
  [
    "nomada",
    "Bolso de viaje para fin de semana",
    "ML",
    "El texto menciona la colección Nómada Sur.",
    "",
  ],
  [
    "vertice",
    "Mochila Vértice Norte de segunda mano",
    "ML",
    "Mochila personal con señales de uso.",
    "",
  ],
  [
    "aurea",
    "Estuche para perfume de viaje",
    "AM",
    "Estuche genérico para atomizadores.",
    "",
  ],
  [
    "nomada",
    "Bolsa Nómada Sur de edición clásica",
    "ML",
    "Bolsa de la colección clásica.",
    "Estudio Nómada Sur",
  ],
];
export const exampleDate = "2026-12-09T14:00:00.000Z";
export function examples(brands, date = exampleDate) {
  return samples.flatMap(([id, title, market, description, seller], i) => {
    const brand = brands.find((b) => b.id === id);
    if (!brand) return [];
    const item = {
      brandId: id,
      brandName: brand.name,
      owner: brand.owner,
      title,
      description,
      seller,
      marketplace: market === "ML" ? "Mercado Libre" : "Amazon",
      url: "https://example.invalid/muestra/" + (i + 1),
      detectedAt: date,
      example: true,
    };
    return [{ ...item, ...classify(brand, item) }];
  });
}
