import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { classify, isProductListing, validateBrands } from "../lib/rules.mjs";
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

test("El audiolibro sobre Chanel se descarta para las clases 3, 18 y 25", () => {
  const chanel = exampleBrands.find((b) => b.name === "Chanel");
  assert.equal(chanel.classes, "3, 18, 25");
  const listing = {
    title:
      "Sleeping with the Enemy: Coco Chanel's Secret War (Edición audio Audible): Hal Vaughan, Susan Denaker, Mark Deakins, Random House Audio: Amazon.com.mx: Libros",
    description: "",
  };
  const result = classify(chanel, listing);
  assert.equal(result.classification, "No infracción");
  assert.equal(result.priority, null);
  assert.equal(result.score, 0);
  assert.match(
    result.signals.join(" "),
    /editorial.*(?:edicion|audio|audible).*16 ni 41/i,
  );

  const withCopySignal = {
    ...listing,
    description: "La obra analiza el comercio de réplicas.",
  };
  assert.equal(classify(chanel, withCopySignal).priority, null);
  for (const classes of ["3, 16", "18, 41"]) {
    assert.equal(
      classify({ ...chanel, classes }, withCopySignal).priority,
      "Alta",
    );
  }
});

test("Cualquier señal editorial activa el descarte fuera de las clases 16 y 41", () => {
  for (const description of [
    "Libros",
    "Película sobre Vértice Norte",
    "Autor: Ana Ruiz",
    "Editorial: Taller",
  ]) {
    assert.equal(
      check("La historia de Vértice Norte", description).classification,
      "No infracción",
    );
  }
  for (const title of [
    "Bolsa Vértice Norte para libros",
    "Perfume de autor Vértice Norte, edición limitada",
  ]) {
    assert.equal(check(title).classification, "No infracción");
  }
});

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
  assert.equal(discounted.priority, "Media");
  assert.equal(discounted.signals.length, 3);
});

test("Solo los indicios de copia o semejanza dan prioridad alta", () => {
  for (const text of [
    "clon",
    "réplica",
    "dupe",
    "inspirado en Vértice Norte",
    "tipo Vértice Norte",
    "copia",
    "imitación",
  ]) {
    const result = check("Bolsa Vértice Norte", text);
    assert.equal(result.priority, "Alta", text);
    assert.ok(result.signals.length >= 2);
  }
  assert.equal(check("Bolsa Vértice Norte tipo bandolera").priority, "Baja");
});

test("Una ficha requiere título de producto y enlace de publicación", () => {
  const url = "https://www.amazon.com.mx/dp/B0TEST0001";
  for (const title of [
    "Amazon.com.mx",
    "Mercado Libre México",
    "",
    "...",
    "Amazon México | Amazon.com.mx",
    "Nike | Amazon.com.mx",
    "Inicio",
  ]) {
    assert.equal(isProductListing({ title, url }, "Nike"), false, title);
  }
  const title = "Jersey Nike | Amazon.com.mx";
  assert.equal(isProductListing({ title, url }, "Nike"), true);
  for (const path of [
    "https://www.amazon.com.mx/s?k=Nike",
    "https://listado.mercadolibre.com.mx/jersey-nike",
  ]) {
    assert.equal(isProductListing({ title, url: path }, "Nike"), false);
  }
  for (const path of [
    "https://articulo.mercadolibre.com.mx/MLM-123456-jersey",
    "https://www.mercadolibre.com.mx/jersey/p/MLM123456",
    "https://www.mercadolibre.com.mx/jersey/up/MLMU123456",
  ]) {
    assert.equal(isProductListing({ title, url: path }, "Nike"), true);
  }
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
    listingLink("https://www.amazon.com.mx/dp/B000000001", [
      "mercadolibre.com.mx",
    ]),
    null,
  );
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
    const index = calls.push(body) - 1;
    return Response.json({
      results: Array.from({ length: body.max_results + 2 }, (_, j) => ({
        url:
          body.include_domains.length === 1 &&
          body.include_domains[0] === "mercadolibre.com.mx"
            ? `https://articulo.mercadolibre.com.mx/MLM-${100000 + index * 100 + j}-bolsa`
            : "https://www.amazon.com.mx/dp/B0TEST" +
              String(index).padStart(2, "0") +
              String(j).padStart(2, "0"),
        title:
          body.query.replace(
            / (?:clon |réplica )?(?:mercadolibre|amazon)\.com\.mx$/,
            "",
          ) + " réplica",
        content: `Vendido por: Tienda de prueba. Consulta: ${body.query}`,
      })),
    });
  });
  const result = await runWatch({ includeFindings: true });
  assert.equal(result.total, 60);
  assert.equal(result.nuevos, 60);
  assert.equal(result.ejemplo, false);
  function checkQueries(brands, quotas) {
    assert.equal(calls.length, brands.length * 5);
    for (const [i, brand] of brands.entries()) {
      const prefix = brand.name + " ";
      const queries = calls.filter((c) => c.query.startsWith(prefix));
      assert.deepEqual(
        queries.map((c) => [c.query.slice(prefix.length), c.include_domains]),
        [
          ["mercadolibre.com.mx", ["mercadolibre.com.mx"]],
          ["clon mercadolibre.com.mx", ["mercadolibre.com.mx"]],
          ["réplica mercadolibre.com.mx", ["mercadolibre.com.mx"]],
          ["amazon.com.mx", ["amazon.com.mx"]],
          ["clon amazon.com.mx", ["amazon.com.mx"]],
        ],
      );
      assert.ok(queries.every((c) => c.max_results > 0));
      assert.equal(
        queries.reduce((sum, c) => sum + c.max_results, 0),
        quotas[i],
      );
    }
  }
  checkQueries(exampleBrands, [12, 12, 12, 12, 12]);
  for (const brand of exampleBrands) {
    const items = result.findings.filter((item) => item.brandId === brand.id);
    const targeted = items.map((item) =>
      / (clon|réplica) (amazon|mercadolibre)\.com\.mx$/.test(item.description),
    );
    assert.deepEqual(targeted, [
      ...Array(8).fill(true),
      ...Array(4).fill(false),
    ]);
  }
  const live = await dashboard();
  assert.equal(live.findings.length, 60);
  assert.ok(
    live.findings.every((f) => !f.example && f.seller === "Tienda de prueba"),
  );
  const { changeState } = await import("../lib/storage.mjs");
  for (const quotas of [
    [],
    [20],
    [20, 20],
    [20, 20, 20],
    [9, 9, 9, 9, 8, 8, 8],
    Array(10).fill(6),
  ]) {
    const brands = quotas.map((_, i) => ({
      ...brand,
      id: "marca-" + i,
      name: "Marca de prueba " + i,
    }));
    await changeState({ type: "portfolio", brands });
    calls.length = 0;
    const scan = await runWatch();
    checkQueries(brands, quotas);
    assert.equal(
      scan.total,
      quotas.reduce((sum, q) => sum + q, 0),
    );
  }
  globalThis.fetch.mock.mockImplementation(async (_, options) => {
    const { query } = JSON.parse(options.body);
    return query.endsWith(" clon amazon.com.mx")
      ? Response.json({ results: [] })
      : new Response(null, { status: 503 });
  });
  const partial = await runWatch();
  assert.equal(partial.marcasFallidas, 10);
  assert.equal(partial.total, 0);
  const lastSuccessful = (await dashboard()).lastRun;
  globalThis.fetch.mock.mockImplementation(
    async () => new Response(null, { status: 503 }),
  );
  await assert.rejects(runWatch(), /Tavily/);
  assert.equal((await dashboard()).lastRun, lastSuccessful);
});
