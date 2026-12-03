import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
// Runs in both modes: against e2e/mock-api.mjs (default) and against a real backend
// (E2E_BASE_URL). Both serve the seeded INTERIOR_STUDY product: table_width 800..2000 step 10
// (default 1200), wood_finish (default oak), has_drawer.
// It is a single test with steps because the real backend allows only a few registrations per
// hour and per IP, so the whole flow shares one registered user.

async function registerAndLogin(page: Page) {
  const email = `cfg-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  const password = "configurator-test-1";
  await page.goto("/register");
  await page.getByLabel("Name").fill("Config Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: /Welcome, Config Tester/ })).toBeVisible();
}
test("catalog and configurator: dashboard to a valid configuration", async ({ page }) => {
  await registerAndLogin(page);
  await test.step("an unknown product shows a not found state", async () => {
    await page.goto("/products/00000000-0000-4000-8000-000000000000");
    await expect(page.getByText("Product not found")).toBeVisible();
    await page.getByRole("link", { name: "Back to products" }).click();
  });
  await test.step("dashboard groups products by category and links to one", async () => {
    // INTERIOR_STUDY is seeded in the MUEBLE_INTERIOR category.
    const cards = page.getByRole("list", { name: "Mueble interior" }).getByRole("listitem");
    await expect(cards.first()).toBeVisible();
    await page.getByRole("link", { name: "Interior study" }).click();
    await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
  });
  const submit = page.getByRole("button", { name: /Request (this model|quotation)/ });
  await test.step("the default model is shown first and can be requested as is", async () => {
    await expect(page.getByText("Default model")).toBeVisible();
    await expect(page.getByRole("button", { name: "Request this model" })).toBeEnabled();
  });
  await test.step("choosing Customise reveals the editable configurator", async () => {
    await page.getByRole("button", { name: "Customise" }).click();
  });
  const width = page.getByLabel(/Table width/).first();
  await test.step("the default configuration is valid according to the server", async () => {
    await expect(width).toHaveValue("1200");
    await expect(page.getByText("The configuration is valid.")).toBeVisible();
    await expect(submit).toBeEnabled();
  });
  await test.step("1200 is on the 800 + n*10 grid", async () => {
    await width.fill("1200");
    await expect(page.getByText("The configuration is valid.")).toBeVisible();
    await expect(submit).toBeEnabled();
  });
  await test.step("1205 is not: the server error is inline and submit is disabled", async () => {
    await width.fill("1205");
    await expect(page.getByText(/800 plus a multiple of 10/)).toBeVisible();
    await expect(width).toHaveAttribute("aria-invalid", "true");
    await expect(width).toHaveAccessibleDescription(/800 plus a multiple of 10/);
    await expect(submit).toBeDisabled();
  });
  await test.step("fixing the value makes the configuration valid again", async () => {
    await width.fill("1210");
    await expect(page.getByText("The configuration is valid.")).toBeVisible();
    await expect(width).not.toHaveAttribute("aria-invalid", "true");
    await expect(submit).toBeEnabled();
  });
  await test.step("request a quotation and land on the progress page", async () => {
    // The destination is validated before anything is sent.
    await submit.click();
    await expect(page.getByText("City is required.")).toBeVisible();
    await expect(page).toHaveURL(/\/products\//);
    await page.getByLabel("Country code").fill("us");
    await page.getByLabel("City").fill("Austin");
    await page.getByLabel("Postal code").fill("73301");
    await page.getByLabel("Address line").fill("1 Main St");
    await submit.click();
    // The first visit compiles the route in the dev server, so allow more time than the default.
    await expect(page).toHaveURL(/\/quotations\/[0-9a-f-]+\/progress$/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Your quotation" })).toBeVisible();
  });
});
