import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { exampleBrands } from "./examples.mjs";

const directory =
  process.env.CENTINELA_DATA_DIR ||
  (process.env.VERCEL
    ? path.join(tmpdir(), "centinela-pi")
    : path.join(process.cwd(), ".centinela"));
const file = path.join(directory, "estado.json");
const fresh = () => ({ brands: exampleBrands, findings: {}, runs: {} });
const memory = (globalThis.__centinelaStorage ||= {
  queue: Promise.resolve(),
  backup: null,
  retryAt: 0,
  useBackup: false,
});

async function database(endpoint, options = {}) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const res = await fetch(new URL("/rest/v1/" + endpoint, base), {
    ...options,
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
  });
  if (!res.ok) throw new Error("Supabase no disponible");
  return res.json();
}
const configured = () =>
  Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
async function local() {
  if (memory.useBackup && memory.backup) return memory.backup;
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return memory.backup || fresh();
  }
}
export async function readState() {
  if (configured() && Date.now() >= memory.retryAt) {
    try {
      const rows = await database(
        "centinela_state?id=eq.1&select=brands,findings,runs",
      );
      const state = rows[0] || fresh();
      memory.backup = state;
      memory.useBackup = true;
      return { state, storage: "supabase" };
    } catch {
      memory.retryAt = Date.now() + 60000;
    }
  }
  return { state: await local(), storage: configured() ? "fallback" : "local" };
}

export async function changeState(change) {
  if (configured() && Date.now() >= memory.retryAt) {
    try {
      const count = await database("rpc/centinela_apply", {
        method: "POST",
        body: JSON.stringify({
          mutation: change,
          initial_brands: exampleBrands,
        }),
      });
      return { count, storage: "supabase" };
    } catch {
      memory.retryAt = Date.now() + 60000;
    }
  }
  const apply = async () => {
    const state = await local();
    let count = 0;
    if (change.type === "portfolio") state.brands = change.brands;
    else {
      for (const item of change.items) {
        const previous = state.findings[item.url];
        if (!previous) count++;
        state.findings[item.url] = {
          ...item,
          detectedAt: previous?.detectedAt || item.detectedAt,
        };
      }
      state.runs[change.mode] = change.date;
    }
    memory.backup = state;
    try {
      await mkdir(directory, { recursive: true });
      const temporary = path.join(directory, randomUUID() + ".json");
      await writeFile(temporary, JSON.stringify(state), { mode: 0o600 });
      await rename(temporary, file);
    } catch {
      memory.useBackup = true;
      return { count, storage: "memory" };
    }
    return { count, storage: configured() ? "fallback" : "local" };
  };
  const result = memory.queue.then(apply, apply);
  memory.queue = result.catch(() => {});
  return result;
}
