import test from "node:test";
import assert from "node:assert/strict";
import { currentPortfolio, exampleBrands, examples } from "../lib/examples.mjs";
import { rememberPanel, restorePanel } from "../lib/panel-state.mjs";

test("Solo la cartera original intacta se sustituye por la del demo", () => {
  const legacy = [
    [
      "vertice",
      "Vértice Norte",
      "Taller Vértice Norte",
      "18, 25",
      "Tienda Vértice Norte",
    ],
    ["aurea", "Áurea Niebla", "Casa Áurea Niebla", "3", "Áurea Directo"],
    ["nomada", "Nómada Sur", "Diseño Nómada Sur", "18", "Estudio Nómada Sur"],
  ].map(([id, name, owner, classes, seller]) => ({
    id,
    name,
    owner,
    classes,
    example: true,
    sellers: [seller],
  }));
  assert.deepEqual(
    currentPortfolio(legacy).map((b) => [b.name, b.classes]),
    [
      ["Carolina Herrera", "3"],
      ["Nike", "25"],
      ["Lululemon", "25"],
      ["Chanel", "3, 18, 25"],
      ["Pineda Covalin", "18, 25"],
    ],
  );
  assert.ok(
    exampleBrands.every(
      (b) => b.owner === "Titular de ejemplo" && !b.sellers.length && b.example,
    ),
  );
  legacy[0].owner = "Titular editado";
  assert.deepEqual(currentPortfolio(legacy), legacy);
  assert.deepEqual(currentPortfolio([]), []);
});

test("El navegador conserva la primera detección, los dos modos y los cambios guardados desde otra pestaña", () => {
  const cache = new Map();
  const storage = {
    getItem: (key) => cache.get(key) ?? null,
    setItem: (key, value) => cache.set(key, value),
  };
  const empty = {
    brands: exampleBrands,
    demo: false,
    storage: "local",
    lastRun: null,
    findings: [],
  };
  const first = "2026-12-11T14:00:00.000Z",
    second = "2026-12-12T14:00:00.000Z";
  const [sample, other] = examples(exampleBrands, first);
  const live = {
    ...sample,
    url: "https://www.amazon.com.mx/dp/B0TEST0001",
    example: false,
  };
  const next = {
    ...live,
    description: "Extracto actualizado",
    detectedAt: second,
  };
  rememberPanel(
    {
      ...empty,
      lastRun: first,
      findings: [
        live,
        {
          ...other,
          url: "https://www.amazon.com.mx/dp/B0TEST0002",
          example: false,
        },
      ],
    },
    storage,
  );
  const merged = rememberPanel(
    { ...empty, lastRun: second, findings: [next] },
    storage,
  );
  assert.equal(merged.findings.length, 2);
  const match = merged.findings.find((f) => f.url === live.url);
  assert.equal(match.detectedAt, first);
  assert.equal(match.description, next.description);
  rememberPanel(
    { ...empty, demo: true, lastRun: second, findings: [sample] },
    storage,
  );
  assert.deepEqual(restorePanel(empty, storage), merged);
  assert.deepEqual(restorePanel({ ...empty, demo: true }, storage).findings, [
    sample,
  ]);
  const cloud = { ...empty, storage: "supabase" };
  assert.deepEqual(restorePanel(cloud, storage), cloud);
});

test("La recarga filtra páginas genéricas antiguas y reclasifica el jersey guardado", () => {
  const lastRun = "2026-12-11T14:00:00.000Z";
  const initial = {
    brands: exampleBrands,
    demo: false,
    storage: "local",
    lastRun: null,
    findings: [],
  };
  const jersey = {
    brandId: "nike",
    title: "Jersey Nike",
    description: "",
    example: false,
    url: "https://www.amazon.com.mx/dp/B0TEST0001",
    detectedAt: lastRun,
    score: 6,
    priority: "Alta",
    classification: "Posible falsificación",
  };
  const generic = {
    ...jersey,
    title: "Amazon.com.mx",
    url: "https://www.amazon.com.mx/dp/B0TEST0002",
  };
  const storage = {
    getItem: () =>
      JSON.stringify({
        brands: exampleBrands,
        live: { lastRun, findings: [generic, jersey] },
      }),
  };
  const panel = restorePanel(initial, storage);
  assert.equal(panel.findings.length, 1);
  assert.equal(panel.findings[0].priority, "Baja");
  assert.equal(panel.findings[0].classification, "Uso idéntico");
});
