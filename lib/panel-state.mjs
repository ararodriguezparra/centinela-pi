import {
  classify,
  isProductListing,
  ordered,
  validateBrands,
} from "./rules.mjs";
import { examples } from "./examples.mjs";

export function portfolioFindings(brands, items) {
  return ordered(
    items.flatMap((item) => {
      const brand = brands.find((b) => b.id === item.brandId);
      return brand && isProductListing(item, brand.name)
        ? [
            {
              ...item,
              brandName: brand.name,
              owner: brand.owner,
              ...classify(brand, item),
            },
          ]
        : [];
    }),
  );
}

// Incoming evidence replaces the previous extract; first detection is historical.
export function mergeFindings(previous, incoming) {
  const byUrl = new Map(previous.map((f) => [f.url, f]));
  for (const item of incoming) {
    const first = byUrl.get(item.url)?.detectedAt;
    byUrl.set(item.url, {
      ...item,
      detectedAt: first && first < item.detectedAt ? first : item.detectedAt,
    });
  }
  return [...byUrl.values()];
}

const key = "centinela-pi:panel:v1";
const mode = (demo) => (demo ? "demo" : "live");

function withSavedHistory(initial, saved) {
  if (!saved) return initial;
  const brands = validateBrands(saved.brands);
  const cached = saved[mode(initial.demo)];
  const server = initial.lastRun ? initial.findings : [];
  const local = cached?.lastRun ? cached.findings : [];
  const serverIsNewer =
    initial.lastRun && (!cached?.lastRun || initial.lastRun > cached.lastRun);
  const lastRun = serverIsNewer ? initial.lastRun : cached?.lastRun || null;
  const items = serverIsNewer
    ? mergeFindings(local, server)
    : mergeFindings(server, local);
  return {
    ...initial,
    brands,
    lastRun,
    findings: portfolioFindings(
      brands,
      initial.demo && !lastRun ? examples(brands) : items,
    ),
  };
}

export function restorePanel(initial, storage) {
  if (initial.storage === "supabase") return initial;
  return withSavedHistory(initial, JSON.parse(storage.getItem(key)));
}

export function rememberPanel(data, storage, portfolioChanged = false) {
  const saved = JSON.parse(storage.getItem(key)) || {};
  if (portfolioChanged || !saved.brands) saved.brands = data.brands;
  const merged = withSavedHistory(data, saved);
  saved[mode(data.demo)] = {
    lastRun: merged.lastRun,
    findings: merged.findings,
  };
  storage.setItem(key, JSON.stringify(saved));
  return merged;
}
