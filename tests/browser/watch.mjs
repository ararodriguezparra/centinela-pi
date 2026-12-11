import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);

async function startInstance(t) {
  const reserve = createServer();
  reserve.listen(0, "127.0.0.1");
  await once(reserve, "listening");
  const port = reserve.address().port;
  await new Promise((resolve) => reserve.close(resolve));
  const directory = await mkdtemp(join(tmpdir(), "centinela-browser-"));
  const server = spawn(
    process.execPath,
    [
      "--require",
      require.resolve("./tavily.cjs"),
      require.resolve("next/dist/bin/next"),
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      env: {
        ...process.env,
        CENTINELA_DATA_DIR: directory,
        TAVILY_API_KEY: "fixture",
        NEXT_PUBLIC_SUPABASE_URL: "",
        SUPABASE_SERVICE_ROLE_KEY: "",
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let log = "";
  server.stdout.on("data", (chunk) => {
    log += chunk;
  });
  server.stderr.on("data", (chunk) => {
    log += chunk;
  });
  const exited = once(server, "exit");
  t.after(async () => {
    server.kill();
    await exited;
    await rm(directory, { recursive: true, force: true });
  });
  const origin = "http://127.0.0.1:" + port;
  for (let attempt = 0; attempt < 100 && server.exitCode === null; attempt++) {
    try {
      if ((await fetch(origin + "/api/cartera")).ok) return origin;
    } catch {
      /* Still starting. */
    }
    await delay(100);
  }
  throw new Error("La instancia de prueba no inició. " + log);
}

test("Vigilar, abrir evidencia, recargar y repetir entre instancias aisladas", async (t) => {
  const pageOrigin = await startInstance(t);
  const apiOrigin = await startInstance(t);
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ baseURL: pageOrigin });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // The page always reloads from an instance that has never seen the first scan or edit.
  let scans = 0;
  await page.route("**/api/{search,cartera}", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const origin =
      path === "/api/search" && scans++ > 0 ? pageOrigin : apiOrigin;
    await route.fulfill({
      response: await route.fetch({ url: origin + path }),
    });
  });
  await page.goto("/");
  await page.getByRole("link", { name: /Cartera de marcas/ }).click();
  await page.getByRole("heading", { name: "Cartera de marcas" }).waitFor();
  const card = page
    .locator(".brand-card")
    .filter({ has: page.getByRole("heading", { name: "Nike", exact: true }) });
  assert.equal(await page.locator(".brand-card").count(), 5);
  await card.getByRole("button", { name: "Editar marca" }).click();
  await page.getByLabel("Nombre de la marca").fill("Nike Demo");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await page.getByRole("heading", { name: "Nike Demo" }).waitFor();
  await page.getByRole("link", { name: "Panel de vigilancia" }).click();

  async function scan() {
    const pending = page.waitForResponse(
      (res) => new URL(res.url()).pathname === "/api/search",
    );
    await page.getByRole("button", { name: "Vigilar ahora" }).click();
    const res = await pending;
    assert.equal(res.status(), 200);
    const result = await res.json();
    await page
      .getByRole("status")
      .filter({ hasText: result.nuevos + " nuevos de 40" })
      .waitFor();
    return result;
  }
  async function assertPanel() {
    await page
      .locator(".finding")
      .filter({ hasText: "Jersey Nike Demo" })
      .waitFor();
    assert.equal(await page.locator(".finding").count(), 24);
    assert.deepEqual(await page.locator(".metric strong").allTextContents(), [
      "24",
      "1",
      "5",
      "16",
    ]);
    assert.match(
      await page.locator(".finding").first().innerText(),
      /Bolsas Chanel Clon/,
    );
    assert.match(
      await page
        .locator(".finding")
        .filter({ hasText: "Jersey Nike Demo" })
        .innerText(),
      /Baja/,
    );
    assert.doesNotMatch(
      await page.locator(".last-run b").innerText(),
      /Sin ejecutar/,
    );
  }

  const first = await scan();
  assert.equal(first.marcasFallidas, 0);
  assert.equal(first.nuevos, 40);
  assert.equal(new Set(first.findings.map((item) => item.url)).size, 40);
  assert.ok(
    first.findings.some(
      (item) =>
        item.title === "nike demo bolsa de viaje" && item.priority === "Baja",
    ),
  );
  assert.equal(first.findings.length, 40);
  assert.equal(first.accionables, 24);
  assert.equal(first.descartados, 16);
  assert.ok(first.findings.every((item) => item.title !== "Amazon.com.mx"));
  const jersey = first.findings.find(
    (item) => item.title === "Jersey Nike Demo",
  );
  assert.equal(jersey.classification, "Uso idéntico");
  assert.deepEqual(jersey.signals, ["La marca aparece en el título."]);
  await assertPanel();
  const date = await page.locator(".last-run b").innerText();
  await page
    .locator(".finding")
    .filter({ hasText: "Jersey Nike Demo" })
    .click();
  await page.getByRole("dialog").waitFor();
  assert.match(await page.locator(".draft").inputValue(), /Nike Demo/);
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Descartados", exact: true }).click();
  await page
    .locator(".finding")
    .filter({ hasText: "Nike Demo de segunda mano" })
    .waitFor();
  assert.equal(await page.locator(".finding").count(), 16);
  const audiobook = page.locator(".finding").filter({
    hasText:
      "Sleeping with the Enemy: Coco Chanel's Secret War (Edición audio Audible): Hal Vaughan, Susan Denaker, Mark Deakins, Random House Audio: Amazon.com.mx: Libros",
  });
  assert.match(await audiobook.innerText(), /No infracción/);
  assert.match(await audiobook.innerText(), /Descartado/);
  assert.equal(
    await page
      .locator(".finding")
      .getByText("Amazon.com.mx", { exact: true })
      .count(),
    0,
  );
  await page.reload();
  await page
    .locator(".finding")
    .filter({ hasText: "Nike Demo de segunda mano" })
    .waitFor();
  await page.getByRole("link", { name: "Panel de vigilancia" }).click();
  await assertPanel();
  assert.equal(await page.locator(".last-run b").innerText(), date);
  await page.getByRole("link", { name: /Cartera de marcas/ }).click();
  await page.getByRole("heading", { name: "Nike Demo" }).waitFor();
  await page.getByRole("link", { name: "Panel de vigilancia" }).click();
  const second = await scan();
  assert.equal(second.nuevos, 0);
  assert.ok(second.fecha > first.fecha);
  await assertPanel();
  assert.deepEqual(errors, []);
});
