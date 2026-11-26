import { expect, test } from "@playwright/test";

test.describe("admin UI (mock API)", () => {
  test.skip(Boolean(process.env.E2E_BASE_URL), "Uses the mock API admin account");

  test("admin creates a material and appends a new price", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("admin@example.com");
    await page.getByLabel("Password").fill("admin-password-123");
    await page.getByRole("button", { name: "Log in" }).click();

    await expect(page.getByRole("link", { name: "Admin" })).toBeVisible();
    await page.getByRole("link", { name: "Admin" }).click();
    await expect(page.getByRole("heading", { name: "Admin overview" })).toBeVisible();

    await page.getByRole("link", { name: "Materials & stock" }).click();
    await expect(page.getByRole("heading", { name: /Materials & inventory/ })).toBeVisible();

    await page.getByLabel("Code").fill("ALUM_BAR");
    await page.getByLabel("Name").fill("Aluminum bar");
    await page.getByLabel("Unit").fill("kg");
    await page.getByLabel(/Procurement lead time/).fill("4");
    await page.getByRole("button", { name: "Create material" }).click();

    const row = page.locator("tr", { hasText: "ALUM_BAR" });
    await expect(row).toBeVisible();

    await row.getByRole("button", { name: "Prices" }).click();
    await expect(page.getByText(/Price history — ALUM_BAR/)).toBeVisible();

    await page.getByLabel("New unit price").fill("9.50");
    await page.getByRole("button", { name: "Add new price" }).click();

    await expect(row).toContainText("9.50 USD");
    await expect(page.getByRole("cell", { name: "9.50 USD" }).first()).toBeVisible();
  });
});
