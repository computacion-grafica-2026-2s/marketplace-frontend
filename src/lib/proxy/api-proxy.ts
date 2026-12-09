import { isIP } from "node:net";

/**
 * Same-origin proxy from `/api/v1/*` to the backend. It runs on the server, reads its settings
 * from the runtime environment on every request, and is not an open proxy: the destination is the
 * fixed origin in BACKEND_INTERNAL_URL and only paths under `/api/v1/` are forwarded.
 * It never logs bodies, tokens or cookies.
 */

type EnvLike = Record<string, string | undefined>;

const API_PREFIX = "/api/v1/";
const DEFAULT_DEV_BACKEND = "http://localhost:8000";
/** Upper bound for one upstream request, in milliseconds. */
export const UPSTREAM_TIMEOUT_MS = 30_000;

/** Request headers copied to the backend. Everything else, including client-sent
 * X-Forwarded-*, X-Real-IP and X-Proxy-Secret, is dropped. */
const FORWARDED_REQUEST_HEADERS = [
  "accept",
  "accept-language",
  "authorization",
  "content-type",
  "cookie",
  "idempotency-key",
  "if-match",
  "if-none-match",
  "user-agent",
  "x-request-id",
  "x-correlation-id",
];

/** Response headers that describe the upstream transfer and must not reach the browser. */
const DROPPED_RESPONSE_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  // fetch() already decoded the body, so these no longer describe it.
  "content-encoding",
  "content-length",
  // Set-Cookie is appended one by one below.
  "set-cookie",
]);

function errorResponse(status: number, code: string, message: string): Response {
  return Response.json(
    { error: { code, message, correlation_id: crypto.randomUUID(), details: [] } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/** Returns the backend origin from BACKEND_INTERNAL_URL, or null when it is missing or invalid. */
export function getBackendOrigin(env: EnvLike = process.env): string | null {
  const raw = env.BACKEND_INTERNAL_URL?.trim() || "";
  const value = raw || (env.NODE_ENV === "production" ? "" : DEFAULT_DEV_BACKEND);
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Returns the path plus query to forward, or null when the request is outside `/api/v1/` or its
 * path could escape it (dot segments, empty segments, encoded slashes or backslashes, NUL).
 * It reads the raw URL, before any normalisation.
 */
export function safeUpstreamPath(requestUrl: string): string | null {
  const match = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*(\/[^?#]*)?(\?[^#]*)?/i.exec(requestUrl);
  const pathname = match?.[1] ?? "";
  const search = match?.[2] ?? "";
  if (!pathname.startsWith(API_PREFIX) || pathname.length === API_PREFIX.length) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(pathname)) return null;
  if (/%(?:2f|5c|00|2e)/i.test(pathname)) return null;
  const segments = pathname.slice(1).split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    return null;
  }
  if (/[\u0000-\u001f\u007f]/.test(search)) return null;
  return pathname + search;
}

function validIp(value: string | null | undefined): string | null {
  const candidate = value?.trim();
  return candidate && isIP(candidate) ? candidate : null;
}

/**
 * The client IP as seen by the frontend, or null. Preference order:
 * 1. `X-Real-IP`, which the Railway edge sets itself.
 * 2. The last valid entry of `X-Forwarded-For`: the edge appends the address it saw, so entries
 *    to the left can be forged by the client and the rightmost one is the only trustworthy one.
 */
export function clientIp(headers: Headers): string | null {
  const real = validIp(headers.get("x-real-ip"));
  if (real) return real;
  const parts = (headers.get("x-forwarded-for") ?? "").split(",");
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const ip = validIp(parts[i]);
    if (ip) return ip;
  }
  return null;
}

export function buildUpstreamHeaders(incoming: Headers, env: EnvLike = process.env) {
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = incoming.get(name);
    if (value !== null) headers.set(name, value);
  }
  const ip = clientIp(incoming);
  if (ip) headers.set("x-forwarded-for", ip);
  const secret = env.PROXY_SHARED_SECRET;
  if (secret) headers.set("x-proxy-secret", secret);
  return headers;
}

export async function proxyToBackend(request: Request): Promise<Response> {
  const origin = getBackendOrigin();
  if (!origin) {
    console.error("api-proxy: BACKEND_INTERNAL_URL is missing or invalid");
    return errorResponse(502, "UPSTREAM_NOT_CONFIGURED", "El servicio no está disponible.");
  }
  const path = safeUpstreamPath(request.url);
  if (!path) return errorResponse(404, "NOT_FOUND", "Ruta no encontrada.");

  const hasBody = request.method !== "GET" && request.method !== "HEAD" && request.body !== null;
  const init: RequestInit & { duplex?: "half" } = {
    method: request.method,
    headers: buildUpstreamHeaders(request.headers),
    body: hasBody ? request.body : undefined,
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  };
  if (hasBody) init.duplex = "half";

  let upstream: Response;
  try {
    upstream = await fetch(`${origin}${path}`, init);
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    // Only the error kind is logged: never the URL, headers or body.
    console.error(`api-proxy: upstream ${timedOut ? "timeout" : "unreachable"}`);
    return timedOut
      ? errorResponse(504, "UPSTREAM_TIMEOUT", "El servicio tardó demasiado en responder.")
      : errorResponse(502, "UPSTREAM_UNAVAILABLE", "El servicio no está disponible.");
  }

  const headers = new Headers();
  upstream.headers.forEach((value, name) => {
    if (!DROPPED_RESPONSE_HEADERS.has(name.toLowerCase())) headers.append(name, value);
  });
  // Set-Cookie goes through untouched (Path, HttpOnly, SameSite, Secure), so the browser binds
  // the cookie to the frontend host.
  for (const cookie of upstream.headers.getSetCookie()) headers.append("set-cookie", cookie);
  const nullBody = upstream.status === 204 || upstream.status === 205 || upstream.status === 304;
  return new Response(nullBody || request.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers,
  });
}
