import { classify } from "./rules.mjs";

export const exampleBrands = [
  ["carolina-herrera", "Carolina Herrera", "3"],
  ["nike", "Nike", "25"],
  ["lululemon", "Lululemon", "25"],
  ["chanel", "Chanel", "3, 18, 25"],
  ["pineda-covalin", "Pineda Covalin", "18, 25"],
].map(([id, name, classes]) => ({
  id,
  name,
  classes,
  owner: "Titular de ejemplo",
  sellers: [],
  example: true,
}));

// Only replace an untouched portfolio from the first demo release.
const originalDemo = [
  [
    "vertice",
    "Vértice Norte",
    "Taller Vértice Norte",
    "18, 25",
    "Tienda Vértice Norte",
  ],
  ["aurea", "Áurea Niebla", "Casa Áurea Niebla", "3", "Áurea Directo"],
  ["nomada", "Nómada Sur", "Diseño Nómada Sur", "18", "Estudio Nómada Sur"],
];
export function currentPortfolio(brands) {
  const original =
    brands.length === originalDemo.length &&
    originalDemo.every(([id, name, owner, classes, seller]) =>
      brands.some(
        (b) =>
          b.example &&
          b.id === id &&
          b.name === name &&
          b.owner === owner &&
          b.classes === classes &&
          b.sellers.length === 1 &&
          b.sellers[0] === seller,
      ),
    );
  return original ? exampleBrands : brands;
}

const samples = [
  [
    "nike",
    "Tenis Nike réplica premium",
    "ML",
    "Tenis deportivos. Antes $1,200, ahora $250.",
    "Bazar de ejemplo",
  ],
  [
    "carolina-herrera",
    "Perfume Carolina Herrera clon de 100 ml",
    "AM",
    "Fragancia floral de 100 ml.",
    "",
  ],
  [
    "pineda-covalin",
    "Bolsa tipo Pineda Covalin",
    "ML",
    "Bolsa de hombro con cierre.",
    "",
  ],
  ["chanel", "Fragancia inspirada en Chanel", "AM", "Atomizador de 50 ml.", ""],
  [
    "lululemon",
    "Leggings Lululemon de entrenamiento",
    "AM",
    "Prenda deportiva.",
    "",
  ],
  [
    "pineda-covalin",
    "Bolso de viaje para fin de semana",
    "ML",
    "El texto menciona Pineda Covalin.",
    "",
  ],
  ["nike", "Tenis Nike de segunda mano", "ML", "Tenis con señales de uso.", ""],
  [
    "carolina-herrera",
    "Estuche para perfume de viaje",
    "AM",
    "Estuche genérico para atomizadores.",
    "",
  ],
  ["chanel", "Bolsa Chanel usada", "ML", "Bolsa personal de segunda mano.", ""],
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
      url: "https://example.invalid/muestra-2/" + (i + 1),
      detectedAt: date,
      example: true,
    };
    return [{ ...item, ...classify(brand, item) }];
  });
}
