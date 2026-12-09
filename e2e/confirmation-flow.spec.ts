import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import {
  login,
  mockApi,
  newUser,
  realBackend,
  registerAndLogin,
  requestQuotation,
  totalPrice,
} from "./helpers";
import type { TestUser } from "./helpers";

// Confirmation and orders (F4). Two modes, like the other specs:
// - Mock (default): e2e/mock-api.mjs serves the confirmation and order endpoints. The test asks
//   the mock for a token (GET /api/v1/__mock/token) for the scenario it needs.
// - Real backend (E2E_BASE_URL): the full stack with the quotation, email and CAD workers and
//   Mailpit. The test requests a quotation, waits for SENT, reads the confirm link from the
//   Mailpit HTTP API (E2E_MAILPIT_URL, default http://127.0.0.1:8025) and opens it.
//   The insufficient-stock and the success scenarios need WOOD_CHAIR stock 0 and 20. They are
//   set with `docker exec <E2E_PG_CONTAINER> psql` (E2E_PG_USER, E2E_PG_DB default to marketplace).
// The token is a credential: no test prints it, and failure messages contain only the path shape.

const mailpit = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:8025";
const pgContainer = process.env.E2E_PG_CONTAINER;

async function mockToken(
  page: Page,
  email: string,
  scenario: "success" | "expired" | "revoked" | "stock" | "confirmed",
): Promise<string> {
  const response = await page.request.get(`${mockApi}/api/v1/__mock/token`, {
    params: { email, scenario },
  });
  return ((await response.json()) as { token: string }).token;
}

/** Counts the POST requests to /confirmations/* made by the page. */
function watchConfirmationPosts(page: Page) {
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/confirmations/")) {
      posts.push(request.method());
    }
  });
  return posts;
}

test.describe("mock API", () => {
  test.skip(realBackend, "Needs the scenarios of the mock API.");
  test.setTimeout(90_000);

  test("preview does not confirm, the button confirms once, the order pages show it", async ({
    page,
  }) => {
    const user = newUser("confirm");
    await registerAndLogin(page, user);
    const token = await mockToken(page, user.email, "success");
    const posts = watchConfirmationPosts(page);

    const response = await page.goto(`/confirm/${token}`);
    expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
    await expect(page).toHaveTitle(/^Confirmar pedido/);
    expect(await page.title()).not.toContain(token);
    await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
    await expect(totalPrice(page)).toHaveText("Precio total: 248.60 USD");
    await expect(page.getByText("Entrega estimada:")).toContainText("9 de diciembre de 2026");
    await expect(
      page.getByText(/La fecha de entrega es una estimación en días hábiles/),
    ).toBeVisible();
    await expect(page.getByText(/Vence en \d+ días?/)).toBeVisible();
    await page.waitForTimeout(1000);
    expect(posts).toHaveLength(0);

    await page.getByRole("button", { name: "Confirmar pedido" }).dblclick();
    await expect(page.getByText("Tu pedido está confirmado")).toBeVisible();
    expect(posts).toHaveLength(1);

    await page.getByRole("link", { name: "Ver tu pedido" }).first().click();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]+$/);
    await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
    await expect(totalPrice(page)).toHaveText("Precio total: 248.60 USD");

    await page.getByRole("link", { name: "Mis pedidos" }).first().click();
    const list = page.getByRole("list", { name: "Pedidos" });
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(list.locator('[data-status="CONFIRMED"]')).toHaveText(/Confirmado/);

    // The link opened again shows the idempotent state and points at the order.
    await page.goto(`/confirm/${token}`);
    await expect(page.getByText("Este pedido ya está confirmado")).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirmar pedido" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Ver tu pedido" })).toBeVisible();
  });

  test("a visitor who is not logged in goes to login and comes back to the same confirm URL", async ({
    page,
  }) => {
    const user: TestUser = newUser("anon");
    await page.request.post(`${mockApi}/api/v1/auth/register`, {
      data: { name: user.name, email: user.email, password: user.password },
    });
    const token = await mockToken(page, user.email, "success");
    const posts = watchConfirmationPosts(page);

    await page.goto(`/confirm/${token}`);
    await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
    await expect(page.getByText(/Debes iniciar sesión para confirmar/)).toBeVisible();
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await expect(page).toHaveURL(/\/login\?next=/);
    expect(posts).toHaveLength(0);

    await login(page, user);
    await expect(page).toHaveURL(new RegExp(`/confirm/${token}$`));
    // Logging in does not confirm: the customer still has to press the button.
    await expect(page.getByRole("button", { name: "Confirmar pedido" })).toBeVisible();
    await page.waitForTimeout(500);
    expect(posts).toHaveLength(0);
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await expect(page.getByText("Tu pedido está confirmado")).toBeVisible();
    expect(posts).toHaveLength(1);
  });

  test("an expired link shows the expiry message", async ({ page }) => {
    const token = await mockToken(page, "nobody@example.com", "expired");
    await page.goto(`/confirm/${token}`);
    await expect(page.getByText("Esta cotización está vencida")).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirmar pedido" })).toHaveCount(0);
  });

  test("a revoked link shows that it is no longer active", async ({ page }) => {
    const token = await mockToken(page, "nobody@example.com", "revoked");
    await page.goto(`/confirm/${token}`);
    await expect(page.getByText("Este enlace ya no está activo")).toBeVisible();
  });

  test("an unknown link gives the generic message", async ({ page }) => {
    await page.goto("/confirm/unknown-token-0123456789abcdef");
    await expect(page.getByText(/no es válido o pertenece a otra cuenta/)).toBeVisible();
  });

  test("insufficient stock explains that nothing was reserved", async ({ page }) => {
    const user = newUser("stock");
    await registerAndLogin(page, user);
    const token = await mockToken(page, user.email, "stock");
    await page.goto(`/confirm/${token}`);
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await expect(page.getByText("No tenemos materiales suficientes en este momento")).toBeVisible();
    await expect(page.getByText(/no se reservó ni se cobró nada/)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Solicitar una nueva cotización" }),
    ).toHaveAttribute("href", /\/products\/[0-9a-f-]+$/);
    await expect(page.getByText("WOOD_CHAIR")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Confirmar pedido" })).toHaveCount(0);
  });

  test("a different logged-in user gets the generic not-valid message", async ({ page }) => {
    const user = newUser("wrong");
    await registerAndLogin(page, user);
    const token = await mockToken(page, "someone-else@example.com", "success");
    await page.goto(`/confirm/${token}`);
    // The preview needs only the token.
    await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await expect(page.getByText(/no es válido o pertenece a otra cuenta/)).toBeVisible();
    await page.goto("/orders");
    await expect(page.getByText("Aún no has confirmado ningún pedido.")).toBeVisible();
  });
});

function setWoodChairStock(quantity: number) {
  execFileSync(
    "docker",
    [
      "exec",
      pgContainer as string,
      "psql",
      "-U",
      process.env.E2E_PG_USER ?? "marketplace",
      "-d",
      process.env.E2E_PG_DB ?? "marketplace",
      "-c",
      `update materials set on_hand_quantity = ${quantity} where code = 'WOOD_CHAIR'`,
    ],
    { stdio: "ignore" },
  );
}

/** Finds the confirm link in the quotation email of `email` through Mailpit. Returns only the path. */
async function confirmPathFromMailpit(page: Page, email: string): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt++) {
    const search = await page.request.get(`${mailpit}/api/v1/search`, {
      params: { query: `to:${email}` },
    });
    const messages = ((await search.json()) as { messages?: { ID: string }[] }).messages ?? [];
    for (const { ID } of messages) {
      const message = await page.request.get(`${mailpit}/api/v1/message/${ID}`);
      const body = (await message.json()) as { Text?: string; HTML?: string };
      const found = /\/confirm\/[A-Za-z0-9_-]{16,128}/.exec(
        `${body.Text ?? ""}\n${body.HTML ?? ""}`,
      );
      if (found) return found[0];
    }
    await page.waitForTimeout(1000);
  }
  throw new Error("No confirmation email with a confirm link arrived in Mailpit.");
}

async function sendQuotation(page: Page, user: TestUser): Promise<string> {
  await registerAndLogin(page, user);
  await requestQuotation(page, "CO");
  await expect(page.getByText("La cotización se envió a tu correo", { exact: true })).toBeVisible({
    timeout: 90_000,
  });
  return confirmPathFromMailpit(page, user.email);
}

test.describe("real backend (workers and Mailpit)", () => {
  test.skip(!realBackend, "Needs E2E_BASE_URL, the workers and Mailpit.");
  test.skip(!pgContainer, "Needs E2E_PG_CONTAINER to set the WOOD_CHAIR stock.");
  test.describe.configure({ mode: "serial" });
  test.setTimeout(180_000);

  test("insufficient stock (WOOD_CHAIR stock 0) shows the friendly message", async ({ page }) => {
    setWoodChairStock(0);
    const path = await sendQuotation(page, newUser("real-stock"));
    const posts = watchConfirmationPosts(page);
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
    await expect(totalPrice(page)).toHaveText("Precio total: 248.60 USD");
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await expect(page.getByText("No tenemos materiales suficientes en este momento")).toBeVisible();
    await expect(page.getByText(/no se reservó ni se cobró nada/)).toBeVisible();
    expect(posts).toHaveLength(1);
    await page.goto("/orders");
    await expect(page.getByText("Aún no has confirmado ningún pedido.")).toBeVisible();
  });

  test("confirm link from the email: preview, confirm, order, repeat is idempotent", async ({
    page,
  }) => {
    setWoodChairStock(20);
    const user = newUser("real-ok");
    const path = await sendQuotation(page, user);
    const posts = watchConfirmationPosts(page);

    const response = await page.goto(path);
    expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
    await expect(page.getByRole("heading", { name: "Confirmar pedido" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
    await expect(totalPrice(page)).toHaveText("Precio total: 248.60 USD");
    await expect(page.getByText("10 días hábiles").first()).toBeVisible();
    await expect(
      page.getByText(/La fecha de entrega es una estimación en días hábiles/),
    ).toBeVisible();
    await expect(page.getByText(/Vence en \d+ días?/)).toBeVisible();
    // Opening the link (like an email scanner) must not confirm anything.
    await page.waitForTimeout(1500);
    expect(posts).toHaveLength(0);

    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await expect(page.getByText("Tu pedido está confirmado")).toBeVisible();
    expect(posts).toHaveLength(1);
    await page.getByRole("link", { name: "Ver tu pedido" }).first().click();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]+$/);
    await expect(page.getByRole("heading", { name: "Interior study" })).toBeVisible();
    await expect(totalPrice(page)).toHaveText("Precio total: 248.60 USD");
    await expect(page.getByText("Confirmado").first()).toBeVisible();

    await page.getByRole("link", { name: "Mis pedidos" }).first().click();
    await expect(page.getByRole("list", { name: "Pedidos" }).getByRole("listitem")).toHaveCount(1);

    await page.goto(path);
    await expect(page.getByText("Este pedido ya está confirmado")).toBeVisible();
    await page.getByRole("link", { name: "Ver tu pedido" }).click();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]+$/);

    // The quotation detail links to the order too.
    await page.goto("/quotations");
    await page.getByRole("list", { name: "Cotizaciones" }).getByRole("link").first().click();
    await expect(page.getByRole("link", { name: "Ver tu pedido" })).toBeVisible();
  });
});
