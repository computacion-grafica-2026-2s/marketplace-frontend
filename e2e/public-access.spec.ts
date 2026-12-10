import { expect, test } from "@playwright/test";
import { realBackend } from "./helpers";

// Sin sesión: inicio, categoría y producto cargan; las rutas privadas llevan a /login.
const MUSIC_BOX = "/products/d3b497d5-832b-46d2-a6bf-766da1b3ad17";

test("sin sesión se ve el inicio, la categoría y el producto", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Productos a tu medida" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Registrarse" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Mis cotizaciones" })).toHaveCount(0);

  await page.getByRole("link", { name: "Mueble interior" }).click();
  await expect(page).toHaveURL(/\/categorias\//);
  await expect(page.getByRole("link", { name: "Interior study" })).toBeVisible();

  await page.getByRole("link", { name: "Interior study" }).click();
  await expect(page).toHaveURL(/\/products\//);
  await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
});

test("sin sesión el producto con modelo muestra el visor 3D", async ({ page }) => {
  test.skip(realBackend, "El modelo 3D de ejemplo solo existe en la API simulada");
  await page.goto(MUSIC_BOX);
  await expect(page.getByRole("group", { name: "Modelo 3D de Music box" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Frontal" })).toBeEnabled({ timeout: 30_000 });
});

for (const path of ["/quotations", "/orders", "/account", "/admin"]) {
  test(`sin sesión ${path} lleva a /login`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}`));
  });
}

test("cotizar sin sesión lleva a /login y vuelve al producto con la configuración", async ({
  page,
}) => {
  test.skip(realBackend, "Necesita un usuario conocido en la API simulada");
  await page.goto(MUSIC_BOX);
  await page.getByRole("button", { name: "Personalizar" }).click();
  await page.getByLabel(/Tune/).selectOption("lullaby");
  await expect(page.getByText("La configuración es válida.")).toBeVisible();
  await page.getByRole("button", { name: "Pedir cotización" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fproducts%2Fd3b497d5/);
});
