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
    url: "https://www.amazon.com.mx/prueba",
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
      findings: [live, { ...other, example: false }],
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
