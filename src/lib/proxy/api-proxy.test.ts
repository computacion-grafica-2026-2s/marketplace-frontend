// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clientIp,
  getBackendOrigin,
  getMaxBodyBytes,
  proxyToBackend,
  resetProxyWarnings,
  safeUpstreamPath,
} from "./api-proxy";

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
  resetProxyWarnings();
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

  it("answers 502 when the backend is unreachable", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    const down = await proxyToBackend(new Request("http://app.test/api/v1/health"));
    expect(down.status).toBe(502);
    expect((await down.json()).error.code).toBe("UPSTREAM_UNAVAILABLE");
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

  it("does not let a client spoof its IP with X-Real-IP or a forged XFF prefix", async () => {
    upstreamOk();
    await proxyToBackend(
      new Request("http://app.test/api/v1/auth/login", {
        headers: { "X-Real-IP": "9.9.9.9", "X-Forwarded-For": "9.9.9.9, 203.0.113.7" },
      }),
    );
    expect(lastCall().headers.get("x-forwarded-for")).toBe("203.0.113.7");
    expect(lastCall().headers.get("x-real-ip")).toBeNull();
    upstreamOk();
    await proxyToBackend(
      new Request("http://app.test/api/v1/auth/login", { headers: { "X-Real-IP": "9.9.9.9" } }),
    );
    expect(lastCall().headers.get("x-forwarded-for")).toBeNull();
  });
  it("uses only the last element of X-Forwarded-For, with no fallback", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" }))).toBe("2.2.2.2");
    expect(clientIp(new Headers({ "x-forwarded-for": "1.1.1.1, <script>" }))).toBeNull();
    expect(clientIp(new Headers({ "x-forwarded-for": "1.1.1.1, " }))).toBeNull();
    expect(clientIp(new Headers({ "x-forwarded-for": "1.1.1.1, unknown" }))).toBeNull();
    expect(clientIp(new Headers({ "x-forwarded-for": "evil, 999.1.1.1" }))).toBeNull();
    expect(clientIp(new Headers())).toBeNull();
  });
  it("rejects IPv6 zones, ports and garbage, and normalises IPv6", () => {
    const last = (value: string) => clientIp(new Headers({ "x-forwarded-for": value }));
    expect(last("1.1.1.1, fe80::1%eth0")).toBeNull();
    expect(last("1.2.3.4:8080")).toBeNull();
    expect(last("[2001:db8::1]:443")).toBeNull();
    expect(last("[2001:db8::1]")).toBeNull();
    expect(last("a".repeat(60))).toBeNull();
    expect(last("2001:0DB8:0000:0000:0000:0000:0000:0001")).toBe("2001:db8::1");
    expect(last("2001:DB8::1")).toBe("2001:db8::1");
    expect(last("::ffff:1.2.3.4")).toBe("::ffff:102:304");
  });
  it("handles a long list and repeated header lines (last element of the joined list)", () => {
    const long = Array.from({ length: 500 }, (_, i) => `10.0.${i % 250}.1`).join(", ");
    expect(clientIp(new Headers({ "x-forwarded-for": `${long}, 203.0.113.5` }))).toBe(
      "203.0.113.5",
    );
    const repeated = new Headers();
    repeated.append("x-forwarded-for", "9.9.9.9");
    repeated.append("x-forwarded-for", "203.0.113.6");
    expect(clientIp(repeated)).toBe("203.0.113.6");
    const repeatedBad = new Headers();
    repeatedBad.append("x-forwarded-for", "203.0.113.6");
    repeatedBad.append("x-forwarded-for", "garbage");
    expect(clientIp(repeatedBad)).toBeNull();
  });
});
describe("missing PROXY_SHARED_SECRET", () => {
  it("warns once in production, without sensitive data, and keeps forwarding", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const error = vi.mocked(console.error);
    for (let i = 0; i < 3; i += 1) {
      upstreamOk();
      const response = await proxyToBackend(
        new Request("http://app.test/api/v1/health", { headers: { "X-Forwarded-For": "1.2.3.4" } }),
      );
      expect(response.status).toBe(200);
    }
    const warnings = error.mock.calls.filter((call) =>
      String(call[0]).includes("PROXY_SHARED_SECRET"),
    );
    expect(warnings).toHaveLength(1);
    expect(String(warnings[0]?.[0])).not.toContain("1.2.3.4");
  });
  it("does not warn outside production or when the secret is set", async () => {
    upstreamOk();
    await proxyToBackend(new Request("http://app.test/api/v1/health"));
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PROXY_SHARED_SECRET", "s3cret");
    upstreamOk();
    await proxyToBackend(new Request("http://app.test/api/v1/health"));
    expect(console.error).not.toHaveBeenCalled();
  });
});
describe("request body limit and timeout", () => {
  it("reads PROXY_MAX_BODY_BYTES with a 2 MB default", () => {
    expect(getMaxBodyBytes({})).toBe(2 * 1024 * 1024);
    expect(getMaxBodyBytes({ PROXY_MAX_BODY_BYTES: "100" })).toBe(100);
    expect(getMaxBodyBytes({ PROXY_MAX_BODY_BYTES: "abc" })).toBe(2 * 1024 * 1024);
    expect(getMaxBodyBytes({ PROXY_MAX_BODY_BYTES: "-5" })).toBe(2 * 1024 * 1024);
  });
  it("answers 413 in the error envelope when Content-Length exceeds the limit", async () => {
    vi.stubEnv("PROXY_MAX_BODY_BYTES", "10");
    const response = await proxyToBackend(
      new Request("http://app.test/api/v1/x", {
        method: "POST",
        headers: { "Content-Length": "11" },
        body: "x".repeat(11),
      }),
    );
    expect(response.status).toBe(413);
    expect((await response.json()).error.code).toBe("PAYLOAD_TOO_LARGE");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("answers 413 when a streamed body without Content-Length goes over the limit", async () => {
    vi.stubEnv("PROXY_MAX_BODY_BYTES", "10");
    fetchMock.mockImplementationOnce(async (_url: string, init: RequestInit) => {
      await new Response(init.body as ReadableStream).arrayBuffer();
      return new Response("{}");
    });
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("x".repeat(6)));
        controller.enqueue(new TextEncoder().encode("x".repeat(6)));
        controller.close();
      },
    });
    const response = await proxyToBackend(
      new Request("http://app.test/api/v1/x", {
        method: "POST",
        body: stream,
        duplex: "half",
      } as RequestInit),
    );
    expect(response.status).toBe(413);
  });
  it("lets a body within the limit through", async () => {
    vi.stubEnv("PROXY_MAX_BODY_BYTES", "10");
    upstreamOk();
    const response = await proxyToBackend(
      new Request("http://app.test/api/v1/x", { method: "POST", body: "0123456789" }),
    );
    expect(response.status).toBe(200);
  });
  it("applies the timeout to the start of the response, not to the body", async () => {
    vi.useFakeTimers();
    try {
      let signal: AbortSignal | undefined;
      fetchMock.mockImplementationOnce(async (_url: string, init: RequestInit) => {
        signal = init.signal as AbortSignal;
        return new Response("{}");
      });
      const response = await proxyToBackend(new Request("http://app.test/api/v1/x"));
      await vi.advanceTimersByTimeAsync(120_000);
      expect(response.status).toBe(200);
      expect(signal?.aborted).toBe(false);
      fetchMock.mockImplementationOnce(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            (init.signal as AbortSignal).addEventListener("abort", () =>
              reject(new Error("abort")),
            );
          }),
      );
      const pending = proxyToBackend(new Request("http://app.test/api/v1/x"));
      await vi.advanceTimersByTimeAsync(31_000);
      expect((await pending).status).toBe(504);
    } finally {
      vi.useRealTimers();
    }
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
