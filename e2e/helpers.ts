import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

export const realBackend = !!process.env.E2E_BASE_URL;
export const mockApi = `http://localhost:${process.env.MOCK_API_PORT ?? "4010"}`;

export interface TestUser {
  name: string;
  email: string;
  password: string;
}

export function newUser(prefix: string, name = "Order Tester"): TestUser {
  return {
    name,
    email: `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`,
    password: "confirmation-test-1",
  };
}

/**
 * The total price paragraph. Its accessible text starts with a visually hidden
 * "Total price: " prefix, so assertions include it, for example "Total price: 248.60 USD".
 */
export const totalPrice = (page: Page) => page.locator("p.total-price");

/** Registers through the UI and logs in. */
export async function registerAndLogin(page: Page, user: TestUser) {
  await page.goto("/register");
  await page.getByLabel("Name").fill(user.name);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);
  await login(page, user);
  await expect(
    page.getByRole("heading", { name: new RegExp(`Bienvenido, ${user.name}`) }),
  ).toBeVisible();
}

export async function login(page: Page, user: TestUser) {
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Log in" }).click();
}

/** Navigates category -> product, customises INTERIOR_STUDY to table_width 1200 and requests a quotation. */
export async function requestQuotation(page: Page, country: string) {
  // Level 1 (home): choose the category. Level 2: choose the product.
  await page.getByRole("link", { name: "Mueble interior" }).click();
  await page.getByRole("link", { name: "Interior study" }).click();
  // Level 3: the page opens on the default-model summary; customise to edit parameters.
  await page.getByRole("button", { name: "Personalizar" }).click();
  await page
    .getByLabel(/Table width/)
    .first()
    .fill("1200");
  await expect(page.getByText("La configuración es válida.")).toBeVisible();
  await page.getByLabel("Country code").fill(country);
  await page.getByLabel("City").fill("Bogota");
  await page.getByLabel("Postal code").fill("110111");
  await page.getByLabel("Address line").fill("1 Main St");
  await page.getByRole("button", { name: "Pedir cotización" }).click();
  await expect(page).toHaveURL(/\/quotations\/[0-9a-f-]+\/progress$/, { timeout: 30_000 });
}
