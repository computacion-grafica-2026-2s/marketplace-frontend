import { expect, test } from "@playwright/test";

test.describe("admin UI (mock API)", () => {
  test.skip(Boolean(process.env.E2E_BASE_URL), "Uses the mock API admin account");

  test("admin creates a material and appends a new price", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").fill("admin@example.com");
    await page.getByLabel("Contraseña").fill("admin-password-123");
    await page.getByRole("button", { name: "Iniciar sesión" }).click();

    await expect(page.getByRole("link", { name: "Administración" })).toBeVisible();
    await page.getByRole("link", { name: "Administración" }).click();
    await expect(page.getByRole("heading", { name: "Resumen de administración" })).toBeVisible();

    await page.getByRole("link", { name: "Materiales e inventario" }).click();
    await expect(page.getByRole("heading", { name: /Materiales e inventario/ })).toBeVisible();

    await page.getByLabel("Código").fill("ALUM_BAR");
    await page.getByLabel("Nombre").fill("Aluminum bar");
    await page.getByLabel("Unidad").fill("kg");
    await page.getByLabel(/Plazo de aprovisionamiento/).fill("4");
    await page.getByRole("button", { name: "Crear material" }).click();

    const row = page.locator("tr", { hasText: "ALUM_BAR" });
    await expect(row).toBeVisible();

    await row.getByRole("button", { name: "Precios" }).click();
    await expect(page.getByText(/Historial de precios — ALUM_BAR/)).toBeVisible();

    await page.getByLabel("Nuevo precio unitario").fill("9.50");
    await page.getByRole("button", { name: "Agregar nuevo precio" }).click();

    await expect(row).toContainText("9.50 USD");
    await expect(page.getByRole("cell", { name: "9.50 USD" }).first()).toBeVisible();
  });
});
