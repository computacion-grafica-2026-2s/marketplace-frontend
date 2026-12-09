import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { API, authHandlers, createState, errorBody, server } from "@/test/api-mock";
import { getProductModel } from "./catalog";
import { apiFetch, setSessionExpiredHandler } from "./client";
import { ApiError } from "./errors";
import { getAccessToken, setAccessToken } from "./token-store";

afterEach(() => vi.restoreAllMocks());

function protectedRoute(state: ReturnType<typeof createState>, calls: string[] = []) {
  return http.get(`${API}/things`, ({ request }) => {
    const header = request.headers.get("Authorization");
    calls.push(header ?? "none");
    const token = header?.replace("Bearer ", "");
    if (!token || !state.validTokens.has(token)) {
      return HttpResponse.json(errorBody("INVALID_CREDENTIALS", "Not authenticated."), {
        status: 401,
      });
    }
    return HttpResponse.json({ ok: true });
  });
}

describe("getProductModel", () => {
  it("sends no cookies and still refreshes the token with the cookie after a 401", async () => {
    const state = createState({ refreshValid: true });
    const seen: string[] = [];
    server.use(
      ...authHandlers(state),
      http.post(`${API}/products/p1/model`, ({ request }) => {
        const token = request.headers.get("Authorization")?.replace("Bearer ", "");
        seen.push(token ?? "none");
        if (!token || !state.validTokens.has(token)) {
          return HttpResponse.json(errorBody("INVALID_CREDENTIALS", "Not authenticated."), {
            status: 401,
          });
        }
        return HttpResponse.json({
          catalog_version: "v1",
          glb_url: "https://bucket.test/a.glb",
          poster_url: "https://bucket.test/a.jpg",
          expires_at: "2026-12-08T10:15:00Z",
          parts: [],
        });
      }),
    );
    setAccessToken("expired");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await expect(getProductModel("p1", { a: "1" })).resolves.toMatchObject({
      catalog_version: "v1",
    });
    const model = fetchSpy.mock.calls.filter(([url]) => String(url).endsWith("/products/p1/model"));
    expect(model).toHaveLength(2);
    for (const [, init] of model) expect(init?.credentials).toBe("omit");
    const refresh = fetchSpy.mock.calls.find(([url]) => String(url).endsWith("/auth/refresh"));
    expect(refresh?.[1]?.credentials).toBe("include");
    expect(seen).toEqual(["expired", "token-1"]);
  });
});
describe("apiFetch", () => {
  it("attaches the in-memory access token as a bearer header", async () => {
    const state = createState({ validTokens: new Set(["abc"]) });
    const calls: string[] = [];
    server.use(...authHandlers(state), protectedRoute(state, calls));
    setAccessToken("abc");
    await expect(apiFetch<{ ok: boolean }>("/things")).resolves.toEqual({ ok: true });
    expect(calls).toEqual(["Bearer abc"]);
    expect(state.refreshCalls).toBe(0);
  });

  it("refreshes once on 401, stores the new token and retries the request", async () => {
    const state = createState({ refreshValid: true });
    const calls: string[] = [];
    server.use(...authHandlers(state), protectedRoute(state, calls));
    setAccessToken("expired");
    await expect(apiFetch<{ ok: boolean }>("/things")).resolves.toEqual({ ok: true });
    expect(state.refreshCalls).toBe(1);
    expect(calls).toEqual(["Bearer expired", "Bearer token-1"]);
    expect(getAccessToken()).toBe("token-1");
  });

  it("sends cookie-dependent requests with credentials: include", async () => {
    const state = createState({ refreshValid: true });
    server.use(...authHandlers(state), protectedRoute(state));
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await apiFetch("/things");
    const refresh = fetchSpy.mock.calls.find(([url]) => String(url).endsWith("/auth/refresh"));
    expect(refresh?.[1]?.credentials).toBe("include");
    const other = fetchSpy.mock.calls.find(([url]) => String(url).endsWith("/things"));
    expect(other?.[1]?.credentials).toBe("same-origin");
  });

  it("shares one refresh request between concurrent 401s", async () => {
    const state = createState({ refreshValid: true });
    server.use(...authHandlers(state), protectedRoute(state));
    setAccessToken("expired");
    await Promise.all([apiFetch("/things"), apiFetch("/things"), apiFetch("/things")]);
    expect(state.refreshCalls).toBe(1);
  });

  it("does not loop: a 401 after a successful refresh fails and ends the session", async () => {
    const state = createState({ refreshValid: true });
    const expired = vi.fn();
    setSessionExpiredHandler(expired);
    let hits = 0;
    server.use(
      ...authHandlers(state),
      http.get(`${API}/things`, () => {
        hits++;
        return HttpResponse.json(errorBody("INVALID_CREDENTIALS", "Nope."), { status: 401 });
      }),
    );
    setAccessToken("expired");
    await expect(apiFetch("/things")).rejects.toMatchObject({ status: 401 });
    expect(hits).toBe(2);
    expect(state.refreshCalls).toBe(1);
    expect(getAccessToken()).toBeNull();
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it("clears the token, notifies and throws the original error when refresh is rejected", async () => {
    const state = createState({ refreshValid: false });
    const expired = vi.fn();
    setSessionExpiredHandler(expired);
    server.use(...authHandlers(state), protectedRoute(state));
    setAccessToken("expired");
    await expect(apiFetch("/things")).rejects.toMatchObject({
      status: 401,
      code: "INVALID_CREDENTIALS",
    });
    expect(state.refreshCalls).toBe(1);
    expect(getAccessToken()).toBeNull();
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it("does not try to refresh for requests with auth: false", async () => {
    const state = createState({ refreshValid: true });
    server.use(...authHandlers(state));
    await expect(
      apiFetch("/auth/login", {
        method: "POST",
        auth: false,
        body: { email: "a@b.co", password: "wrong" },
      }),
    ).rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
    expect(state.refreshCalls).toBe(0);
  });

  it("parses the error envelope with correlation id and details", async () => {
    server.use(
      http.post(`${API}/things`, () =>
        HttpResponse.json(
          errorBody("VALIDATION_FAILED", "Invalid input.", "corr-9", [
            { field: "email", issue: "not a valid email" },
          ] as never),
          { status: 422 },
        ),
      ),
    );
    const error = await apiFetch("/things", { method: "POST", body: {}, auth: false }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      code: "VALIDATION_FAILED",
      message: "Invalid input.",
      correlationId: "corr-9",
      details: [{ field: "email", issue: "not a valid email" }],
    });
  });

  it("exposes Retry-After on 429", async () => {
    server.use(
      http.get(`${API}/things`, () =>
        HttpResponse.json(errorBody("RATE_LIMITED", "Slow down."), {
          status: 429,
          headers: { "Retry-After": "30" },
        }),
      ),
    );
    await expect(apiFetch("/things", { auth: false })).rejects.toMatchObject({
      code: "RATE_LIMITED",
      retryAfterSeconds: 30,
    });
  });

  it("maps a non-envelope error body to a generic ApiError", async () => {
    server.use(
      http.get(`${API}/things`, () => new HttpResponse("<html>boom</html>", { status: 502 })),
    );
    await expect(apiFetch("/things", { auth: false })).rejects.toMatchObject({
      status: 502,
      code: "UNEXPECTED_RESPONSE",
    });
  });

  it("maps a network failure to NETWORK_ERROR without refreshing", async () => {
    const state = createState({ refreshValid: true });
    server.use(
      ...authHandlers(state),
      http.get(`${API}/things`, () => HttpResponse.error()),
    );
    await expect(apiFetch("/things")).rejects.toMatchObject({ status: 0, code: "NETWORK_ERROR" });
    expect(state.refreshCalls).toBe(0);
  });

  it("returns undefined for 204", async () => {
    server.use(http.post(`${API}/things`, () => new HttpResponse(null, { status: 204 })));
    await expect(apiFetch("/things", { method: "POST", auth: false })).resolves.toBeUndefined();
  });

  it("never writes tokens to the console", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    const state = createState({ refreshValid: true });
    server.use(...authHandlers(state), protectedRoute(state));
    setAccessToken("secret-expired-token");
    await apiFetch("/things");
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls));
    expect(logged).not.toContain("secret-expired-token");
    expect(logged).not.toContain("token-1");
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});
