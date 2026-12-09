import { expect, test } from "@playwright/test";

// One smoke test: route protection, register, login, session survives reload, logout.
test("register, log in, protected pages and log out", async ({ page }) => {
  const email = `smoke-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  const password = "smoke-test-password-1";

  // Unauthenticated users are redirected from protected pages.
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount/);

  // Register.
  await page.getByRole("link", { name: "Registrarse" }).first().click();
  await page.getByLabel("Nombre").fill("Smoke Tester");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByLabel("Confirmar contraseña").fill(password);
  await page.getByRole("button", { name: "Registrarse" }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);

  // Log in.
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("heading", { name: /Bienvenido, Smoke Tester/ })).toBeVisible();

  // The access token is in memory only.
  const stored = await page.evaluate(
    () => window.localStorage.length + window.sessionStorage.length,
  );
  expect(stored).toBe(0);

  // The session is restored from the refresh cookie after a reload.
  await page.goto("/account");
  await expect(page.getByText(email)).toBeVisible();

  // Log out, then the protected page redirects again.
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount/);
});
