import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { totalPrice } from "./helpers";
// Quotation flow (F3). Two modes, like the other specs:
// - Mock (default): e2e/mock-api.mjs scripts the pipeline. Every status request moves it one step
//   (PENDING, CALCULATING, GENERATING_CAD, GENERATING_PDF, SENDING_EMAIL, SENT). Destination
//   country "XF" ends in FAILED and "XR" in REQUIRES_REVIEW.
// - Real backend (E2E_BASE_URL): with the quotation worker running, the pipeline today stops at
//   GENERATING_CAD (the CAD worker and the email come in later tasks). The seeded transport rate
//   exists for country CO only, so the happy path uses CO.
// Each test registers its own user. The real backend allows 5 registrations per hour per IP.
const realBackend = !!process.env.E2E_BASE_URL;
async function registerAndLogin(page: Page, name = "Quote Tester") {
  const email = `quote-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  const password = "quotation-test-1";
  await page.goto("/register");
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByLabel("Confirmar contraseña").fill(password);
  await page.getByRole("button", { name: "Registrarse" }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(
    page.getByRole("heading", { name: new RegExp(`Bienvenido, ${name}`) }),
  ).toBeVisible();
}
/** Configures INTERIOR_STUDY with table_width 1200 and requests a quotation. */
async function requestQuotation(page: Page, country: string) {
  // Level 1 (home) -> category -> product.
  await page.getByRole("link", { name: "Mueble interior" }).click();
  await page.getByRole("link", { name: "Interior study" }).click();
  // The product page opens on the default-model summary; customise to edit parameters.
  await page.getByRole("button", { name: "Personalizar" }).click();
  const width = page.getByLabel(/Table width/).first();
  await width.fill("1200");
  await expect(page.getByText("La configuración es válida.")).toBeVisible();
  await page.getByLabel("Código de país").fill(country);
  await page.getByLabel("Ciudad").fill("Bogota");
  await page.getByLabel("Código postal").fill("110111");
  await page.getByLabel("Dirección").fill("1 Main St");
  await page.getByRole("button", { name: "Pedir cotización" }).click();
  // The first visit compiles the route in the dev server, so allow more time than the default.
  await expect(page).toHaveURL(/\/quotations\/[0-9a-f-]+\/progress$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Tu cotización" })).toBeVisible();
}
const currentStep = (page: Page) => page.locator('[aria-current="step"]');
test.describe("mock pipeline", () => {
  test.skip(realBackend, "Needs the scripted pipeline of the mock API.");
  test.setTimeout(120_000);
  test("progress to SENT, then detail and history", async ({ page }) => {
    await registerAndLogin(page);
    await requestQuotation(page, "CO");
    await test.step("the step indicator follows the status values", async () => {
      // The mock moves one step per poll (3 s). The first steps can pass while the dev server is
      // still compiling the page, so only a step in the middle of the pipeline is awaited.
      await expect(page.getByRole("list", { name: "Progreso de la cotización" })).toBeVisible();
      await expect(currentStep(page)).toContainText("Generando plano CAD", {
        timeout: 20_000,
      });
      await expect(page.locator(".step-done")).not.toHaveCount(0);
    });
    await test.step("SENT tells the user the quotation was emailed", async () => {
      await expect(
        page.getByText("La cotización se envió a tu correo", { exact: true }),
      ).toBeVisible({
        timeout: 30_000,
      });
      await expect(currentStep(page)).toHaveCount(0);
    });
    await test.step("the detail page shows the API values", async () => {
      await page.getByRole("link", { name: "Ver detalle de la cotización" }).click();
      await expect(page).toHaveURL(/\/quotations\/[0-9a-f-]+$/);
      await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
      await expect(totalPrice(page)).toHaveText("Precio total: 248.60 USD");
      await expect(
        page.getByRole("table", { name: "Desglose del precio" }).getByRole("row"),
      ).toHaveCount(9);
      await expect(page.getByRole("rowheader", { name: "Materiales" })).toBeVisible();
      await expect(page.getByRole("rowheader", { name: "Impuestos" })).toBeVisible();
      await expect(page.getByText("10 días hábiles")).toBeVisible();
      await expect(page.getByText("Entrega estimada:")).toContainText("9 de diciembre de 2026");
      await expect(
        page.getByText(/La fecha de entrega es una estimación en días hábiles/),
      ).toBeVisible();
      await expect(page.getByText(/Vence en \d+ días?/)).toBeVisible();
      // Display names come from the parameter definitions.
      await expect(page.getByText("Table width (PLACEHOLDER)")).toBeVisible();
    });
    await test.step("the header link opens the history with a status badge", async () => {
      await page.getByRole("link", { name: "Mis cotizaciones" }).first().click();
      await expect(page).toHaveURL(/\/quotations$/);
      const list = page.getByRole("list", { name: "Cotizaciones" });
      await expect(list.getByRole("listitem")).toHaveCount(1);
      await expect(list.getByText("Enviada")).toBeVisible();
      await list.getByRole("link", { name: "Interior study" }).click();
      await expect(totalPrice(page)).toHaveText("Precio total: 248.60 USD");
    });
  });
  test("a failed quotation shows a friendly message, not the code", async ({ page }) => {
    await registerAndLogin(page);
    await requestQuotation(page, "XF");
    await expect(page.getByText("No pudimos preparar tu cotización")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText(/No tenemos un precio vigente/)).toBeVisible();
    await expect(page.getByText("MATERIAL_PRICE_MISSING")).toHaveCount(0);
    await expect(page.getByText(/^Referencia:/)).toBeVisible();
  });
  test("a quotation that needs review says we are reviewing the request", async ({ page }) => {
    await registerAndLogin(page);
    await requestQuotation(page, "XR");
    await expect(page.getByText("Estamos revisando tu solicitud")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("link", { name: "Ver detalle de la cotización" }).click();
    await expect(page.getByText("Estimación no disponible")).toBeVisible();
    await expect(page.getByText("El precio aún no está disponible.")).toBeVisible();
  });
});
test.describe("real backend", () => {
  test.skip(!realBackend, "Needs E2E_BASE_URL and a backend with the quotation worker.");
  test.setTimeout(120_000);
  test("INTERIOR_STUDY 1200: progress reaches GENERATING_CAD, detail shows 248.60 and 10 days", async ({
    page,
  }) => {
    await registerAndLogin(page);
    await requestQuotation(page, "CO");
    await test.step("the progress page reaches Preparing technical drawing", async () => {
      await expect(currentStep(page)).toContainText("Generando plano CAD", {
        timeout: 30_000,
      });
    });
    await test.step("the detail page shows the calculated quotation", async () => {
      await page.getByRole("link", { name: "Ver detalle de la cotización" }).click();
      await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
      await expect(totalPrice(page)).toHaveText("Precio total: 248.60 USD");
      await expect(page.getByText("10 días hábiles").first()).toBeVisible();
      await expect(page.getByText("Entrega estimada:")).toContainText(/\d{4}/);
      await expect(
        page.getByText(/La fecha de entrega es una estimación en días hábiles/),
      ).toBeVisible();
      await expect(page.getByText(/Vence en \d+ días?/)).toBeVisible();
    });
    await test.step("the history lists it", async () => {
      await page.getByRole("link", { name: "Mis cotizaciones" }).first().click();
      const list = page.getByRole("list", { name: "Cotizaciones" });
      await expect(list.getByRole("listitem")).toHaveCount(1);
      await expect(list.getByText("248.60 USD")).toBeVisible();
    });
  });
});
