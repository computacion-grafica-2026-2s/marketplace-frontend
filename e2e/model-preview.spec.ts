import { expect, test } from "@playwright/test";
import type { Request } from "@playwright/test";
import { newUser, realBackend, registerAndLogin } from "./helpers";

// Mock mode only: e2e/mock-api.mjs serves a 3D model (the tiny sample GLB, from its own origin with
// CORS) for the music box and answers 404 MODEL_NOT_AVAILABLE for every other product. WebGL runs
// in headless Chromium (SwiftShader), so the viewer really loads the model here.
test.skip(realBackend, "The 3D model needs the mock API (the real catalog is a separate bucket)");

const MUSIC_BOX = "/products/d3b497d5-832b-46d2-a6bf-766da1b3ad17";
const INTERIOR_STUDY = "/products/49646096-de4f-4813-9975-ebf75121cfd0";
const isModelRequest = (request: Request) =>
  request.method() === "POST" && /\/products\/[^/]+\/model$/.test(request.url());

test("personalización con modelo 3D: visor, piezas, cambio de opción y nota del PDF", async ({
  page,
}) => {
  await registerAndLogin(page, newUser("model"));
  const first = page.waitForRequest(isModelRequest);
  await page.goto(MUSIC_BOX);
  expect((await first).postDataJSON()).toMatchObject({
    configuration: { box_width: "120", tune: "waltz", engraving: false },
  });

  await test.step("el visor reemplaza la imagen genérica", async () => {
    await expect(page.getByRole("heading", { name: "Music box" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Modelo 3D de Music box" })).toBeVisible();
    // The model is loaded when the view buttons are enabled.
    await expect(page.getByRole("button", { name: "Frontal" })).toBeEnabled({ timeout: 30_000 });
    await expect(page.getByTestId("image-placeholder")).toHaveCount(0);
  });
  await test.step("panel de piezas con las etiquetas del endpoint y nota del PDF", async () => {
    const parts = page.getByRole("group", { name: "Piezas" });
    await expect(parts.getByLabel("Base de la caja")).toBeChecked();
    await parts.getByLabel("Frente").uncheck();
    await expect(parts.getByLabel("Frente")).not.toBeChecked();
    await expect(
      page.getByText(
        "El PDF 3D del correo se abre mejor con Adobe Acrobat Reader en un computador.",
      ),
    ).toBeVisible();
  });
  await test.step("el formulario no depende del visor", async () => {
    await expect(page.getByRole("button", { name: "Pedir este modelo" })).toBeEnabled();
  });
  await test.step("al cambiar una opción se pide otro modelo", async () => {
    await page.getByRole("button", { name: "Personalizar" }).click();
    const second = page.waitForRequest(isModelRequest);
    await page.getByLabel(/Tune/).selectOption("lullaby");
    expect((await second).postDataJSON()).toMatchObject({ configuration: { tune: "lullaby" } });
    await expect(page.getByRole("button", { name: "Frontal" })).toBeEnabled({ timeout: 30_000 });
    // The new model is a new viewer: all parts are visible again.
    await expect(page.getByRole("group", { name: "Piezas" }).getByLabel("Frente")).toBeChecked();
  });
});

test("un producto sin modelo conserva la interfaz actual", async ({ page }) => {
  await registerAndLogin(page, newUser("nomodel"));
  const asked = page.waitForResponse((response) => isModelRequest(response.request()));
  await page.goto(INTERIOR_STUDY);
  expect((await asked).status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
  await expect(page.getByTestId("image-placeholder")).toBeVisible();
  await expect(page.getByText("Modelo por defecto")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pedir este modelo" })).toBeEnabled();
  await expect(page.locator(".viewer3d")).toHaveCount(0);
  await expect(page.getByText("No se pudo cargar la vista 3D")).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`móvil de 390 px (${colorScheme}): sin desbordes y con el botón de pedir al alcance`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 390, height: 844 });
    await registerAndLogin(page, newUser(`mobile-${colorScheme}`));
    await page.goto(MUSIC_BOX);
    await expect(page.getByRole("button", { name: "Frontal" })).toBeEnabled({ timeout: 30_000 });

    const overflow = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      wide: Array.from(document.querySelectorAll("body *"))
        .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
        .map((element) => `${element.tagName}.${element.className}`)
        .slice(0, 5),
    }));
    expect(overflow.page).toBeLessThanOrEqual(0);
    expect(overflow.wide).toEqual([]);

    const canvas = await page.locator(".viewer3d-canvas").boundingBox();
    expect(canvas?.height).toBeLessThanOrEqual(22 * 16 + 1);
    expect(canvas?.height).toBeGreaterThanOrEqual(14 * 16 - 1);

    const submit = page.getByRole("button", { name: "Pedir este modelo" });
    await submit.scrollIntoViewIfNeeded();
    await expect(submit).toBeInViewport();
    await expect(submit).toBeEnabled();
  });
}
