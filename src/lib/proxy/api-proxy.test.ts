// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientIp, getBackendOrigin, proxyToBackend, safeUpstreamPath } from "./api-proxy";

const fetchMock = vi.fn();

function upstreamOk(body = "{}", init: ResponseInit = {}) {
  fetchMock.mockResolvedValueOnce(new Response(body, { status: 200, ...init }));
}

function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return { url, init, headers: init.headers as Headers };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("BACKEND_INTERNAL_URL", "http://backend.internal:8000");
  vi.stubEnv("PROXY_SHARED_SECRET", "");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("proxyToBackend", () => {
  it("forwards method, query, body and the allowed headers to the fixed backend", async () => {
    upstreamOk('{"id":1}', { status: 201 });
    const request = new Request("http://app.test/api/v1/quotations?x=1&y=a%20b", {
      method: "POST",
      headers: {
        Authorization: "Bearer tok",
        "Content-Type": "application/json",
        "Idempotency-Key": "k-1",
        Cookie: "refresh_token=r",
        "X-Request-ID": "rid",
        Host: "evil.test",
        "X-Not-Listed": "nope",
      },
      body: JSON.stringify({ a: "b" }),
    });
    const response = await proxyToBackend(request);
    const { url, init, headers } = lastCall();
    expect(url).toBe("http://backend.internal:8000/api/v1/quotations?x=1&y=a%20b");
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("manual");
    expect(headers.get("authorization")).toBe("Bearer tok");
    expect(headers.get("content-type")).toBe("application/json");
    expect(headers.get("idempotency-key")).toBe("k-1");
    expect(headers.get("cookie")).toBe("refresh_token=r");
    expect(headers.get("x-request-id")).toBe("rid");
    expect(headers.get("x-not-listed")).toBeNull();
    expect(headers.get("host")).toBeNull();
    expect(await new Response(init.body as ReadableStream).text()).toBe('{"a":"b"}');
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: 1 });
  });

  it("sends no body on GET", async () => {
    upstreamOk();
    await proxyToBackend(new Request("http://app.test/api/v1/health"));
    expect(lastCall().init.body).toBeUndefined();
  });

  it("returns Set-Cookie headers without touching their attributes", async () => {
    const upstream = new Response("{}", { status: 200 });
    upstream.headers.append(
      "set-cookie",
      "refresh_token=abc; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Secure; Max-Age=60",
    );
    upstream.headers.append("set-cookie", "other=1; Path=/; HttpOnly; SameSite=Strict");
    fetchMock.mockResolvedValueOnce(upstream);
    const response = await proxyToBackend(
      new Request("http://app.test/api/v1/auth/login", { method: "POST", body: "{}" }),
    );
    expect(response.headers.getSetCookie()).toEqual([
      "refresh_token=abc; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Secure; Max-Age=60",
      "other=1; Path=/; HttpOnly; SameSite=Strict",
    ]);
  });

  it("keeps the error status and body", async () => {
    const body =
      '{"error":{"code":"RATE_LIMITED","message":"x","correlation_id":"c","details":[]}}';
    fetchMock.mockResolvedValueOnce(
      new Response(body, { status: 429, headers: { "Retry-After": "30" } }),
    );
    const response = await proxyToBackend(new Request("http://app.test/api/v1/auth/login"));
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("30");
    expect(await response.text()).toBe(body);
  });

  it("does not follow redirects and passes them through", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(null, { status: 307, headers: { Location: "http://elsewhere.test/x" } }),
    );
    const response = await proxyToBackend(new Request("http://app.test/api/v1/things"));
    expect(lastCall().init.redirect).toBe("manual");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://elsewhere.test/x");
  });

  it("returns 404 and does not call the backend outside /api/v1/", async () => {
    for (const url of [
      "http://app.test/api/v2/x",
      "http://app.test/api/v1",
      "http://app.test/api/v1/",
      "http://app.test/other",
    ]) {
      const response = await proxyToBackend(new Request(url));
      expect(response.status, url).toBe(404);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 502 when the backend is unreachable and 504 on timeout", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    const down = await proxyToBackend(new Request("http://app.test/api/v1/health"));
    expect(down.status).toBe(502);
    expect((await down.json()).error.code).toBe("UPSTREAM_UNAVAILABLE");
    fetchMock.mockRejectedValueOnce(new DOMException("t", "TimeoutError"));
    const slow = await proxyToBackend(new Request("http://app.test/api/v1/health"));
    expect(slow.status).toBe(504);
  });

  it("passes a timeout signal to fetch", async () => {
    upstreamOk();
    await proxyToBackend(new Request("http://app.test/api/v1/health"));
    expect(lastCall().init.signal).toBeInstanceOf(AbortSignal);
  });

  it("does not log the URL, headers or body on failure", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed secret-token"));
    await proxyToBackend(
      new Request("http://app.test/api/v1/auth/login?t=SECRETQ", {
        method: "POST",
        headers: { Authorization: "Bearer SECRETH", Cookie: "c=SECRETC" },
        body: "SECRETB",
      }),
    );
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    for (const word of ["SECRETQ", "SECRETH", "SECRETC", "SECRETB", "secret-token"]) {
      expect(logged).not.toContain(word);
    }
  });
});

describe("trusted proxy headers", () => {
  it("sends X-Proxy-Secret only when PROXY_SHARED_SECRET is set, replacing a client one", async () => {
    upstreamOk();
    await proxyToBackend(
      new Request("http://app.test/api/v1/health", { headers: { "X-Proxy-Secret": "forged" } }),
    );
    expect(lastCall().headers.get("x-proxy-secret")).toBeNull();
    vi.stubEnv("PROXY_SHARED_SECRET", "s3cret");
    upstreamOk();
    await proxyToBackend(
      new Request("http://app.test/api/v1/health", { headers: { "X-Proxy-Secret": "forged" } }),
    );
    expect(lastCall().headers.get("x-proxy-secret")).toBe("s3cret");
  });

  it("does not echo the secret in the response", async () => {
    vi.stubEnv("PROXY_SHARED_SECRET", "s3cret");
    upstreamOk();
    const response = await proxyToBackend(new Request("http://app.test/api/v1/health"));
    expect(JSON.stringify([...response.headers])).not.toContain("s3cret");
  });

  it("builds a single X-Forwarded-For from the edge address, never the client's list", async () => {
    upstreamOk();
    await proxyToBackend(
      new Request("http://app.test/api/v1/health", {
        headers: { "X-Forwarded-For": "6.6.6.6, 203.0.113.9" },
      }),
    );
    expect(lastCall().headers.get("x-forwarded-for")).toBe("203.0.113.9");
  });

  it("prefers X-Real-IP, ignores invalid values and sends nothing without an address", () => {
    expect(
      clientIp(new Headers({ "x-real-ip": "198.51.100.4", "x-forwarded-for": "1.1.1.1" })),
    ).toBe("198.51.100.4");
    expect(
      clientIp(new Headers({ "x-real-ip": "not-an-ip", "x-forwarded-for": "2001:db8::1" })),
    ).toBe("2001:db8::1");
    expect(clientIp(new Headers({ "x-forwarded-for": "1.1.1.1, <script>" }))).toBe("1.1.1.1");
    expect(clientIp(new Headers({ "x-forwarded-for": "evil, 999.1.1.1" }))).toBeNull();
    expect(clientIp(new Headers())).toBeNull();
  });
});

describe("safeUpstreamPath", () => {
  it("accepts API paths and keeps the query", () => {
    expect(safeUpstreamPath("http://a.test/api/v1/auth/me")).toBe("/api/v1/auth/me");
    expect(safeUpstreamPath("http://a.test/api/v1/x?next=/..//y")).toBe("/api/v1/x?next=/..//y");
  });

  it.each([
    "http://a.test/api/v1/../admin",
    "http://a.test/api/v1/./x",
    "http://a.test/api/v1/%2e%2e/x",
    "http://a.test/api/v1/%2E%2E/x",
    "http://a.test/api/v1/a%2fb",
    "http://a.test/api/v1/a%5cb",
    "http://a.test/api/v1/a\\b",
    "http://a.test/api/v1//x",
    "http://a.test/api/v1/x//",
    "http://a.test/api/v1/%00",
    "http://a.test/api/v10/x",
    "http://a.test/x/api/v1/y",
  ])("rejects %s", (url) => {
    expect(safeUpstreamPath(url)).toBeNull();
  });

  it("cannot change the destination host", async () => {
    upstreamOk();
    await proxyToBackend(new Request("http://app.test/api/v1/@evil.test/x"));
    expect(lastCall().url).toBe("http://backend.internal:8000/api/v1/@evil.test/x");
  });
});

describe("getBackendOrigin", () => {
  it("uses the localhost default only outside production", () => {
    expect(getBackendOrigin({ NODE_ENV: "development" })).toBe("http://localhost:8000");
    expect(getBackendOrigin({ NODE_ENV: "production" })).toBeNull();
  });

  it("keeps only the origin and rejects other schemes", () => {
    expect(getBackendOrigin({ BACKEND_INTERNAL_URL: "http://backend:8000/api/v1/" })).toBe(
      "http://backend:8000",
    );
    expect(getBackendOrigin({ BACKEND_INTERNAL_URL: "file:///etc/passwd" })).toBeNull();
    expect(getBackendOrigin({ BACKEND_INTERNAL_URL: "nonsense" })).toBeNull();
  });

  it("answers 502 when production has no BACKEND_INTERNAL_URL", async () => {
    vi.stubEnv("BACKEND_INTERNAL_URL", "");
    vi.stubEnv("NODE_ENV", "production");
    const response = await proxyToBackend(new Request("http://app.test/api/v1/health"));
    expect(response.status).toBe(502);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
