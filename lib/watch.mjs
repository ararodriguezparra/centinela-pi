import { classify, ordered, parseSeller } from "./rules.mjs";
import { examples } from "./examples.mjs";
import { readState, changeState } from "./storage.mjs";

const domains = ["mercadolibre.com.mx", "amazon.com.mx"];
const maxPerBrand = 20;
const maxPerRun = 60;

export function listingLink(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || url.port)
      return null;
    const index = domains.findIndex(
      (d) => url.hostname === d || url.hostname.endsWith("." + d),
    );
    if (index < 0 || url.pathname === "/") return null;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (
        /^(utm_|ref$|ref_|tag$|tracking_id$|matt_|source$|position$|search_layout$|type$)/i.test(
          key,
        )
      )
        url.searchParams.delete(key);
    }
    url.searchParams.sort();
    const asin =
      index === 1 &&
      url.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i);
    if (asin)
      return {
        url: "https://www.amazon.com.mx/dp/" + asin[1].toUpperCase(),
        marketplace: "Amazon",
      };
    return {
      url: url.href,
      marketplace: index === 0 ? "Mercado Libre" : "Amazon",
    };
  } catch {
    return null;
  }
}

async function searchBrand(brand, quota, date, key) {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key,
    },
    body: JSON.stringify({
      query:
        '"' + brand.name + '" (réplica OR inspirado OR dupe OR tipo OR clon)',
      search_depth: "basic",
      include_domains: domains,
      max_results: quota,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(14000),
  });
  if (!res.ok) throw new Error("Búsqueda no disponible");
  const data = await res.json();
  if (!Array.isArray(data.results))
    throw new Error("Respuesta de búsqueda inválida");
  return data.results.slice(0, quota).flatMap((result) => {
    const link = listingLink(result?.url);
    if (!link || typeof result.title !== "string" || !result.title.trim())
      return [];
    const description =
      typeof result.content === "string" ? result.content.slice(0, 4000) : "";
    const item = {
      ...link,
      title: result.title.slice(0, 600),
      description,
      seller: parseSeller(description),
      detectedAt: date,
      brandId: brand.id,
      brandName: brand.name,
      owner: brand.owner,
      example: false,
    };
    return [{ ...item, ...classify(brand, item) }];
  });
}

export async function dashboard() {
  const { state, storage } = await readState();
  const demo = !process.env.TAVILY_API_KEY;
  const lastRun = state.runs[demo ? "demo" : "live"] || null;
  const stored = Object.values(state.findings).filter(
    (f) => f.example === demo,
  );
  const items = demo && !lastRun ? examples(state.brands) : stored;
  const findings = items.flatMap((f) => {
    const brand = state.brands.find((b) => b.id === f.brandId);
    return brand
      ? [
          {
            ...f,
            brandName: brand.name,
            owner: brand.owner,
            ...classify(brand, f),
          },
        ]
      : [];
  });
  return {
    brands: state.brands,
    findings: ordered(findings),
    lastRun,
    demo,
    storage,
  };
}

export async function runWatch() {
  const { state } = await readState();
  const key = process.env.TAVILY_API_KEY;
  const date = new Date().toISOString();
  let items,
    failed = 0;
  if (!key) items = examples(state.brands, date);
  else {
    const n = state.brands.length;
    const budget = Math.min(n * maxPerBrand, maxPerRun);
    const responses = await Promise.allSettled(
      state.brands.map((brand, index) => {
        const quota = Math.floor(budget / n) + Number(index < budget % n);
        return searchBrand(brand, quota, date, key);
      }),
    );
    failed = responses.filter((r) => r.status === "rejected").length;
    if (failed && failed === n)
      throw new Error(
        "Tavily no pudo completar la búsqueda. Revisa la llave, la conexión y el saldo, e intenta de nuevo.",
      );
    const unique = new Map();
    for (const r of responses) {
      if (r.status !== "fulfilled") continue;
      for (const item of r.value) {
        const previous = unique.get(item.url);
        if (
          !previous ||
          item.score > previous.score ||
          (previous.classification === "No infracción" &&
            item.classification !== "No infracción")
        )
          unique.set(item.url, item);
      }
    }
    items = [...unique.values()];
  }
  const { count, storage } = await changeState({
    type: "scan",
    mode: key ? "live" : "demo",
    items,
    date,
  });
  return {
    nuevos: count,
    total: items.length,
    accionables: items.filter((f) => f.priority).length,
    descartados: items.filter((f) => !f.priority).length,
    marcasFallidas: failed,
    ejemplo: !key,
    fecha: date,
    almacenamiento: storage,
  };
}
