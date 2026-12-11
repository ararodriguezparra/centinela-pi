import { portfolioFindings } from "./panel-state.mjs";
import {
  classify,
  includesName,
  isProductListing,
  parseSeller,
} from "./rules.mjs";
import { currentPortfolio, examples } from "./examples.mjs";
import { readState, changeState } from "./storage.mjs";

const domains = ["mercadolibre.com.mx", "amazon.com.mx"];
const maxPerBrand = 20;
const maxPerRun = 60;
const articleDomain = "articulo.mercadolibre.com.mx";
const amazonDomain = "amazon.com.mx";

export class TavilyError extends Error {}

function quotaShare(total, count, index) {
  return Math.floor(total / count) + Number(index < total % count);
}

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

// Tavily sometimes supplies the product URL itself as its title. Only use
// a descriptive slug from an identifiable product path, never a category URL.
function listingTitle(result) {
  if (result.title !== result.url) return result.title;
  const path = new URL(result.url).pathname;
  const slug =
    path.match(/^\/MLM-\d+-(.+?)(?:-_JM)?\/?$/i)?.[1] ||
    path.match(/^\/([^/]+)\/(?:dp|p|up)\/[^/]+/i)?.[1];
  if (!slug) return "";
  try {
    return decodeURIComponent(slug).replace(/[-_]+/g, " ").trim();
  } catch {
    return "";
  }
}

async function searchBrand(brand, domain, quota, date, key) {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key,
    },
    body: JSON.stringify({
      query:
        domain === articleDomain
          ? `"${brand.name}"`
          : `"${brand.name}" (réplica OR inspirado OR dupe OR tipo OR clon)`,
      search_depth: "basic",
      include_domains: [domain],
      max_results: quota,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(14000),
  });
  if (!res.ok) throw new TavilyError(`HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data.results))
    throw new TavilyError("Respuesta de búsqueda inválida");
  return data.results.slice(0, quota).flatMap((result) => {
    const link = listingLink(result?.url);
    if (!link) return [];
    const title = listingTitle(result);
    if (!isProductListing({ title, url: link.url }, brand.name)) return [];
    const description =
      typeof result.content === "string" ? result.content.slice(0, 4000) : "";
    const item = {
      ...link,
      title: title.slice(0, 600),
      description,
      seller: parseSeller(description),
      detectedAt: date,
      brandId: brand.id,
      brandName: brand.name,
      owner: brand.owner,
      example: false,
    };
    return [item];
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
  let items;
  const incompleteBrands = new Set();
  const errors = [];
  if (!key) items = examples(brands, date);
  else {
    const n = brands.length;
    const budget = Math.min(n * maxPerBrand, maxPerRun);
    const requests = brands.flatMap((brand, index) => {
      const quota = quotaShare(budget, n, index);
      return [
        { brand, domain: articleDomain, quota: Math.ceil(quota / 2) },
        { brand, domain: amazonDomain, quota: Math.floor(quota / 2) },
      ];
    });
    const responses = await Promise.allSettled(
      requests.map(({ brand, domain, quota }) =>
        searchBrand(brand, domain, quota, date, key),
      ),
    );
    const unique = new Map();
    responses.forEach((response, index) => {
      const { brand, domain } = requests[index];
      if (response.status === "rejected") {
        const err = response.reason;
        const cause =
          err instanceof TavilyError
            ? err.message
            : err?.name === "TimeoutError"
              ? "Tiempo de espera agotado"
              : "Error de conexión o respuesta";
        errors.push(`${brand.name} · ${domain} · ${cause}`);
        incompleteBrands.add(brand.id);
        return;
      }
      for (const item of response.value) {
        const previous = unique.get(item.url);
        const matches = includesName(
          item.title + " " + item.description,
          brand.name,
        );
        if (!previous || (!previous.matches && matches))
          unique.set(item.url, { brand, item, matches });
      }
    });
    if (requests.length && errors.length === requests.length) {
      throw new TavilyError(
        "Fallaron todas las consultas de Tavily. " + errors.join("; "),
      );
    }
    items = Array.from(unique.values(), ({ brand, item }) => ({
      ...item,
      ...classify(brand, item),
    }));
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
    marcasFallidas: incompleteBrands.size,
    erroresBusqueda: errors,
    ejemplo: !key,
    fecha: date,
    almacenamiento: storage,
  };
}
