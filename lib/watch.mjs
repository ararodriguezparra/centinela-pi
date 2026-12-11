import { portfolioFindings } from "./panel-state.mjs";
import { classify, isProductListing, parseSeller } from "./rules.mjs";
import { currentPortfolio, examples } from "./examples.mjs";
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
    if (
      !link ||
      !isProductListing({ title: result.title, url: link.url }, brand.name)
    )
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
  const brands = currentPortfolio(state.brands);
  const items = demo && !lastRun ? examples(brands) : stored;
  return {
    brands,
    findings: portfolioFindings(brands, items),
    lastRun,
    demo,
    storage,
  };
}

export async function runWatch({
  browserBrands,
  knownUrls,
  includeFindings = false,
} = {}) {
  const { state, storage: source } = await readState();
  const brands =
    (source !== "supabase" && browserBrands) || currentPortfolio(state.brands);
  const key = process.env.TAVILY_API_KEY;
  const date = new Date().toISOString();
  let items,
    failed = 0;
  if (!key) items = examples(brands, date);
  else {
    const n = brands.length;
    const budget = Math.min(n * maxPerBrand, maxPerRun);
    const responses = await Promise.allSettled(
      brands.map((brand, index) => {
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
    ...(includeFindings
      ? {
          brands,
          findings: items.map((item) => ({
            ...item,
            detectedAt: state.findings[item.url]?.detectedAt || item.detectedAt,
          })),
        }
      : {}),
    nuevos:
      storage !== "supabase" && knownUrls
        ? items.filter((item) => !knownUrls.has(item.url)).length
        : count,
    total: items.length,
    accionables: items.filter((f) => f.priority).length,
    descartados: items.filter((f) => !f.priority).length,
    marcasFallidas: failed,
    ejemplo: !key,
    fecha: date,
    almacenamiento: storage,
  };
}
