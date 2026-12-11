import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { classify, validateBrands } from "../lib/rules.mjs";
import { exampleBrands } from "../lib/examples.mjs";

const brand = {
  id: "vertice-prueba",
  name: "Vértice Norte",
  owner: "Titular de prueba",
  classes: "18",
  sellers: ["Tienda Vértice Norte"],
  example: true,
};
const check = (title, description = "", seller = "") =>
  classify(brand, { title, description, seller });

test("La coincidencia respeta palabras completas, acentos y vendedores autorizados", () => {
  assert.equal(check("Vértice Nortes").classification, "No infracción");
  assert.equal(check("VERTICE NORTE").classification, "Uso idéntico");
  assert.equal(
    check("Vértice Norte", "", "tienda vertice norte").priority,
    null,
  );
  assert.throws(
    () => validateBrands([brand, { ...brand, id: "otra" }]),
    /una sola vez/,
  );
});

test("Reventa descriptiva y expresiones de imitación se distinguen", () => {
  for (const term of [
    "usada",
    "pre-loved",
    "segunda mano",
    "usada de tipo bandolera",
  ])
    assert.equal(
      check("Bolsa Vértice Norte " + term).classification,
      "Uso descriptivo legítimo",
    );
  assert.equal(check("Bolsa Vértice Norte usada · réplica").priority, "Alta");
  assert.equal(
    check("Dupe inspirado en Vértice Norte").classification,
    "Uso confuso",
  );
});

test("El riesgo adicional requiere indicios observables", () => {
  const plain = check("Mochila Vértice Norte", "Precio $50");
  assert.equal(plain.priority, "Baja");
  assert.equal(plain.signals.length, 1);
  const discounted = check(
    "Mochila Vértice Norte",
    "Antes $1,200, ahora $250.",
    "Otro vendedor",
  );
  assert.equal(discounted.priority, "Alta");
  assert.equal(discounted.signals.length, 3);
});

test("Búsqueda compartida, presupuesto global, origen y persistencia", async (t) => {
  process.env.CENTINELA_DATA_DIR = await mkdtemp(
    join(tmpdir(), "centinela-test-"),
  );
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.TAVILY_API_KEY;
  const { runWatch, dashboard, listingLink } = await import("../lib/watch.mjs");
  assert.equal(listingLink("https://amazon.com.mx.example.invalid/a"), null);
  assert.equal(
    listingLink("https://www.amazon.com.mx/x/dp/B000000001/ref=x?tag=demo").url,
    "https://www.amazon.com.mx/dp/B000000001",
  );
  assert.equal((await dashboard()).lastRun, null);
  const demo = await Promise.all([runWatch(), runWatch()]);
  assert.equal(
    demo.reduce((n, r) => n + r.nuevos, 0),
    9,
  );
  assert.deepEqual(
    (await dashboard()).findings.map((i) => i.example),
    Array(9).fill(true),
  );
  process.env.TAVILY_API_KEY = "fixture";
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(url, "https://api.tavily.com/search");
    assert.equal(options.headers.Authorization, "Bearer fixture");
    assert.equal(body.search_depth, "basic");
    assert.deepEqual(body.include_domains, [
      "mercadolibre.com.mx",
      "amazon.com.mx",
    ]);
    const index = calls.push(body) - 1;
    return Response.json({
      results: Array.from({ length: body.max_results + 2 }, (_, j) => ({
        url: "https://www.amazon.com.mx/item-" + index + "-" + j,
        title: body.query.split('"')[1] + " réplica",
        content: "Vendido por: Tienda de prueba.",
      })),
    });
  });
  const result = await runWatch();
  assert.equal(result.total, 60);
  assert.equal(result.nuevos, 60);
  assert.equal(result.ejemplo, false);
  assert.equal(calls.length, exampleBrands.length);
  assert.deepEqual(
    calls.map((c) => c.max_results),
    [12, 12, 12, 12, 12],
  );
  const live = await dashboard();
  assert.equal(live.findings.length, 60);
  assert.ok(
    live.findings.every((f) => !f.example && f.seller === "Tienda de prueba"),
  );
  const { changeState } = await import("../lib/storage.mjs");
  for (const quotas of [[20], [20, 20], [20, 20, 20], [9, 9, 9, 9, 8, 8, 8]]) {
    const brands = quotas.map((_, i) => ({
      ...brand,
      id: "marca-" + i,
      name: "Marca de prueba " + i,
    }));
    await changeState({ type: "portfolio", brands });
    calls.length = 0;
    const scan = await runWatch();
    assert.deepEqual(
      calls.map((c) => c.max_results),
      quotas,
    );
    assert.equal(
      scan.total,
      quotas.reduce((sum, q) => sum + q, 0),
    );
  }
  const lastSuccessful = (await dashboard()).lastRun;
  globalThis.fetch.mock.mockImplementation(
    async () => new Response(null, { status: 503 }),
  );
  await assert.rejects(runWatch(), /Tavily/);
  assert.equal((await dashboard()).lastRun, lastSuccessful);
});
