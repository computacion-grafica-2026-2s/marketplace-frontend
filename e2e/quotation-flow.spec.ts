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
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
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
  await page.getByLabel("Country code").fill(country);
  await page.getByLabel("City").fill("Bogota");
  await page.getByLabel("Postal code").fill("110111");
  await page.getByLabel("Address line").fill("1 Main St");
  await page.getByRole("button", { name: "Pedir cotización" }).click();
  // The first visit compiles the route in the dev server, so allow more time than the default.
  await expect(page).toHaveURL(/\/quotations\/[0-9a-f-]+\/progress$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Your quotation" })).toBeVisible();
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
      await expect(page.getByRole("list", { name: "Quotation progress" })).toBeVisible();
      await expect(currentStep(page)).toContainText("Preparing technical drawing", {
        timeout: 20_000,
      });
      await expect(page.locator(".step-done")).not.toHaveCount(0);
    });
    await test.step("SENT tells the user the quotation was emailed", async () => {
      await expect(page.getByText("The quotation was emailed to you", { exact: true })).toBeVisible(
        {
          timeout: 30_000,
        },
      );
      await expect(currentStep(page)).toHaveCount(0);
    });
    await test.step("the detail page shows the API values", async () => {
      await page.getByRole("link", { name: "View quotation details" }).click();
      await expect(page).toHaveURL(/\/quotations\/[0-9a-f-]+$/);
      await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
      await expect(totalPrice(page)).toHaveText("Total price: 248.60 USD");
      await expect(
        page.getByRole("table", { name: "Price breakdown" }).getByRole("row"),
      ).toHaveCount(9);
      await expect(page.getByText("10 working days")).toBeVisible();
      await expect(page.getByText("Estimated delivery:")).toContainText("December 9, 2026");
      await expect(page.getByText(/not a carrier commitment/)).toBeVisible();
      await expect(page.getByText(/Expires in \d+ days?/)).toBeVisible();
      // Display names come from the parameter definitions.
      await expect(page.getByText("Table width (PLACEHOLDER)")).toBeVisible();
    });
    await test.step("the header link opens the history with a status badge", async () => {
      await page.getByRole("link", { name: "My quotations" }).first().click();
      await expect(page).toHaveURL(/\/quotations$/);
      const list = page.getByRole("list", { name: "Quotations" });
      await expect(list.getByRole("listitem")).toHaveCount(1);
      await expect(list.getByText("Sent")).toBeVisible();
      await list.getByRole("link", { name: "Interior study" }).click();
      await expect(totalPrice(page)).toHaveText("Total price: 248.60 USD");
    });
  });
  test("a failed quotation shows a friendly message, not the code", async ({ page }) => {
    await registerAndLogin(page);
    await requestQuotation(page, "XF");
    await expect(page.getByText("We could not prepare your quotation")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText(/do not have a current price/)).toBeVisible();
    await expect(page.getByText("MATERIAL_PRICE_MISSING")).toHaveCount(0);
    await expect(page.getByText(/^Reference:/)).toBeVisible();
  });
  test("a quotation that needs review says we are reviewing the request", async ({ page }) => {
    await registerAndLogin(page);
    await requestQuotation(page, "XR");
    await expect(page.getByText("We are reviewing your request")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("link", { name: "View quotation details" }).click();
    await expect(page.getByText("Estimate unavailable")).toBeVisible();
    await expect(page.getByText("The price is not available yet.")).toBeVisible();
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
      await expect(currentStep(page)).toContainText("Preparing technical drawing", {
        timeout: 30_000,
      });
    });
    await test.step("the detail page shows the calculated quotation", async () => {
      await page.getByRole("link", { name: "View quotation details" }).click();
      await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
      await expect(totalPrice(page)).toHaveText("Total price: 248.60 USD");
      await expect(page.getByText("10 working days").first()).toBeVisible();
      await expect(page.getByText("Estimated delivery:")).toContainText(/\d{4}/);
      await expect(page.getByText(/not a carrier commitment/)).toBeVisible();
      await expect(page.getByText(/Expires in \d+ days?/)).toBeVisible();
    });
    await test.step("the history lists it", async () => {
      await page.getByRole("link", { name: "My quotations" }).first().click();
      const list = page.getByRole("list", { name: "Quotations" });
      await expect(list.getByRole("listitem")).toHaveCount(1);
      await expect(list.getByText("248.60 USD")).toBeVisible();
    });
  });
});
