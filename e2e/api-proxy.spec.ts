import { expect, test } from "@playwright/test";
import { newUser, realBackend, registerAndLogin } from "./helpers";

// The browser only talks to the frontend origin; the Next.js server proxies /api/v1/* to the mock
// (BACKEND_INTERNAL_URL). Mock mode only: the echo endpoints exist in e2e/mock-api.mjs.
test.skip(realBackend, "uses mock-only endpoints");

const SECRET = "e2e-proxy-secret-not-real";

test("the session survives a reload through the proxy (refresh cookie)", async ({ page }) => {
  const user = newUser("proxy-reload");
  const refreshRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/auth/refresh")) refreshRequests.push(request.url());
  });
  await registerAndLogin(page, user);

  await page.reload();

  await expect(
    page.getByRole("heading", { name: new RegExp(`Bienvenido, ${user.name}`) }),
  ).toBeVisible();
  await expect(page).not.toHaveURL(/\/login/);
  // The restore went to the frontend origin, not to the mock port.
  expect(refreshRequests.length).toBeGreaterThan(0);
  for (const url of refreshRequests) expect(new URL(url).origin).toBe(new URL(page.url()).origin);
  const cookies = await page.context().cookies();
  const refresh = cookies.find((cookie) => cookie.name === "refresh_token");
  expect(refresh).toMatchObject({
    domain: "localhost",
    path: "/api/v1/auth",
    httpOnly: true,
    sameSite: "Lax",
  });
});

test("forwards method, body, headers and cookie, and adds the trusted proxy headers", async ({
  page,
  context,
}) => {
  await page.goto("/login");
  await context.addCookies([
    { name: "probe", value: "abc", url: `${new URL(page.url()).origin}/api/v1/` },
  ]);
  const response = await page.request.post("/api/v1/__mock/echo", {
    headers: {
      Authorization: "Bearer test-token",
      "Idempotency-Key": "idem-1",
      "X-Request-ID": "req-1",
      "X-Forwarded-For": "6.6.6.6, 203.0.113.9",
      "X-Proxy-Secret": "forged",
    },
    data: { hello: "mundo" },
  });
  expect(response.status()).toBe(200);
  const echo = (await response.json()) as {
    method: string;
    body: string;
    headers: Record<string, string>;
  };
  expect(echo.method).toBe("POST");
  expect(JSON.parse(echo.body)).toEqual({ hello: "mundo" });
  expect(echo.headers.authorization).toBe("Bearer test-token");
  expect(echo.headers["idempotency-key"]).toBe("idem-1");
  expect(echo.headers["x-request-id"]).toBe("req-1");
  expect(echo.headers["content-type"]).toContain("application/json");
  expect(echo.headers.cookie).toContain("probe=abc");
  // The configured secret replaces a forged one, and X-Forwarded-For is one address, not the list.
  expect(echo.headers["x-proxy-secret"]).toBe(SECRET);
  expect(echo.headers["x-forwarded-for"]).toBe("203.0.113.9");
});

test("never exposes the shared secret to the browser", async ({ page }) => {
  const response = await page.request.get("/api/v1/__mock/echo");
  expect(JSON.stringify(response.headersArray())).not.toContain(SECRET);
  const html = await (await page.request.get("/login")).text();
  expect(html).not.toContain(SECRET);
  await page.goto("/login");
  const scripts = await page.evaluate(() =>
    Array.from(document.scripts, (script) => script.src).filter(Boolean),
  );
  for (const src of scripts) {
    expect(await (await page.request.get(src)).text()).not.toContain(SECRET);
  }
});

test("returns Set-Cookie with its attributes unchanged", async ({ page }) => {
  const response = await page.request.get("/api/v1/__mock/cookies");
  const cookies = response
    .headersArray()
    .filter((header) => header.name.toLowerCase() === "set-cookie")
    .map((header) => header.value);
  expect(cookies).toEqual([
    "probe_a=1; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Secure; Max-Age=60",
    "probe_b=2; Path=/api/v1/auth; HttpOnly; SameSite=Strict",
  ]);
});

test("keeps the status code and the error body of the backend", async ({ page }) => {
  const response = await page.request.get("/api/v1/__mock/error");
  expect(response.status()).toBe(503);
  expect((await response.json()).error).toMatchObject({ code: "MOCK_UNAVAILABLE" });
});

test("does not follow redirects", async ({ page }) => {
  const response = await page.request.get("/api/v1/__mock/redirect", { maxRedirects: 0 });
  expect(response.status()).toBe(302);
  expect(response.headers().location).toBe("/api/v1/health");
});

test("does not forward paths outside /api/v1/ or with dot segments", async ({ page }) => {
  // The mock answers 200 on /api/v1/health, so a 200 here means the path escaped. Plain "../"
  // and "%2e%2e" are resolved by the client or by the URL parser before the handler runs (a
  // resolved path that stays under /api/v1/ is harmless), so the unit tests cover the raw forms.
  for (const path of [
    "/api/v1/%2e%2e/%2e%2e/health",
    "/api/v1/a/%2fhealth",
    "/api/v1//health",
    "/api/v1/%5c..%5chealth",
  ]) {
    const response = await page.request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).not.toBe(200);
  }
  expect((await page.request.get("/api/v2/health")).status()).toBe(404);
  expect((await page.request.get("/api/health")).status()).toBe(404);
});
