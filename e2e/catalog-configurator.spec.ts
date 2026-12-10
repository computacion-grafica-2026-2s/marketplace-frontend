import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
// Runs in both modes: against e2e/mock-api.mjs (default) and against a real backend
// (E2E_BASE_URL). Both serve the seeded INTERIOR_STUDY product (category MUEBLE_INTERIOR):
// table_width 800..2000 step 10 (default 1200), wood_finish (default oak), has_drawer.
// One test with steps because the real backend allows only a few registrations per hour and IP.

async function registerAndLogin(page: Page) {
  const email = `cfg-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  const password = "configurator-test-1";
  await page.goto("/register");
  await page.getByLabel("Nombre").fill("Config Tester");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByLabel("Confirmar contraseña").fill(password);
  await page.getByRole("button", { name: "Registrarse" }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("heading", { name: /Bienvenido, Config Tester/ })).toBeVisible();
}
test("catálogo y personalización: de las categorías a una configuración válida", async ({
  page,
}) => {
  await registerAndLogin(page);
  await test.step("un producto desconocido muestra el estado de no encontrado", async () => {
    await page.goto("/products/00000000-0000-4000-8000-000000000000");
    await expect(page.getByText("Producto no encontrado")).toBeVisible();
    await page.getByRole("link", { name: "Volver a las categorías" }).click();
  });
  await test.step("nivel 1: el inicio muestra las categorías", async () => {
    await expect(page.getByRole("link", { name: "Mueble interior" })).toBeVisible();
    await page.getByRole("link", { name: "Mueble interior" }).click();
  });
  await test.step("nivel 2: la categoría lista sus productos", async () => {
    await expect(page.getByRole("heading", { name: "Mueble interior" })).toBeVisible();
    await page.getByRole("link", { name: "Interior study" }).click();
    await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
  });
  const submit = page.getByRole("button", { name: /Pedir (este modelo|cotización)/ });
  await test.step("nivel 3: se muestra el modelo por defecto y se puede pedir tal cual", async () => {
    await expect(page.getByText("Modelo por defecto")).toBeVisible();
    await expect(page.getByRole("button", { name: "Pedir este modelo" })).toBeEnabled();
  });
  await test.step("al personalizar aparecen las opciones editables", async () => {
    await page.getByRole("button", { name: "Personalizar" }).click();
  });
  const width = page.getByLabel(/Table width/).first();
  await test.step("la configuración por defecto es válida según el servidor", async () => {
    await expect(width).toHaveValue("1200");
    await expect(page.getByText("La configuración es válida.")).toBeVisible();
    await expect(submit).toBeEnabled();
  });
  await test.step("1200 está en la cuadrícula 800 + n*10", async () => {
    await width.fill("1200");
    await expect(page.getByText("La configuración es válida.")).toBeVisible();
    await expect(submit).toBeEnabled();
  });
  await test.step("1205 no lo está: el error del servidor es inline y el envío se deshabilita", async () => {
    await width.fill("1205");
    await expect(page.getByText(/800 plus a multiple of 10/)).toBeVisible();
    await expect(width).toHaveAttribute("aria-invalid", "true");
    await expect(width).toHaveAccessibleDescription(/800 plus a multiple of 10/);
    await expect(submit).toBeDisabled();
  });
  await test.step("corregir el valor hace la configuración válida de nuevo", async () => {
    await width.fill("1210");
    await expect(page.getByText("La configuración es válida.")).toBeVisible();
    await expect(width).not.toHaveAttribute("aria-invalid", "true");
    await expect(submit).toBeEnabled();
  });
  await test.step("pedir una cotización y llegar a la página de progreso", async () => {
    // The destination is validated before anything is sent.
    await submit.click();
    await expect(page.getByText("La ciudad es obligatoria.")).toBeVisible();
    await expect(page).toHaveURL(/\/products\//);
    await page.getByLabel("Código de país").fill("us");
    await page.getByLabel("Ciudad").fill("Austin");
    await page.getByLabel("Código postal").fill("73301");
    await page.getByLabel("Dirección").fill("1 Main St");
    await submit.click();
    // The first visit compiles the route in the dev server, so allow more time than the default.
    await expect(page).toHaveURL(/\/quotations\/[0-9a-f-]+\/progress$/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Tu cotización" })).toBeVisible();
  });
});
