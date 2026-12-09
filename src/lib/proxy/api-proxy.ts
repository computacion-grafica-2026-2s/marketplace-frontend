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
/** Upper bound to receive the start of the upstream response (status and headers), in
 * milliseconds. It does not cut the body once it has started. */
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

function tooLarge(): Response {
  return errorResponse(413, "PAYLOAD_TOO_LARGE", "El cuerpo de la petición es demasiado grande.");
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

const MAX_IP_LENGTH = 45;

/** Same rules as the backend (`client_ip.py`): no zones, ports, empty or garbage; IPv6 normalised. */
function validIp(value: string | null | undefined): string | null {
  const candidate = value?.trim();
  if (!candidate || candidate.length > MAX_IP_LENGTH || candidate.includes("%")) return null;
  const version = isIP(candidate);
  if (version === 0) return null;
  if (version === 4) return candidate;
  try {
    // The URL parser normalises IPv6 (compressed, lower case), like Python's ipaddress.
    return new URL(`http://[${candidate}]`).hostname.slice(1, -1);
  } catch {
    return null;
  }
}

/**
 * The client IP as seen by the frontend, or null: only the last element of the incoming
 * `X-Forwarded-For`, the one added by the closest trusted hop (the Railway edge). Everything to
 * its left, and `X-Real-IP`, can be chosen by the client and is ignored. If the last element is
 * not a valid IP the result is null (no fallback to earlier elements).
 * Repeated header lines reach us already joined with commas.
 */
export function clientIp(headers: Headers): string | null {
  const last = (headers.get("x-forwarded-for") ?? "").split(",").at(-1);
  return validIp(last);
}

let warnedMissingSecret = false;

/** Resets the one-time warning. For tests only. */
export function resetProxyWarnings(): void {
  warnedMissingSecret = false;
}

function warnIfSecretMissing(env: EnvLike): void {
  if (env.PROXY_SHARED_SECRET || env.NODE_ENV !== "production" || warnedMissingSecret) return;
  warnedMissingSecret = true;
  console.error(
    "api-proxy: PROXY_SHARED_SECRET is not set; the backend will see the frontend IP for every client",
  );
}

const DEFAULT_MAX_BODY_BYTES = 2 * 1024 * 1024;

/** Maximum request body size in bytes (`PROXY_MAX_BODY_BYTES`, default 2 MB). */
export function getMaxBodyBytes(env: EnvLike = process.env): number {
  const parsed = Number(env.PROXY_MAX_BODY_BYTES?.trim());
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_BODY_BYTES;
}

export function buildUpstreamHeaders(incoming: Headers, env: EnvLike = process.env) {
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = incoming.get(name);
    if (value !== null) headers.set(name, value);
  }
  const ip = clientIp(incoming);
  if (ip) headers.set("x-forwarded-for", ip);
  warnIfSecretMissing(env);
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
  const maxBytes = getMaxBodyBytes();
  const declared = Number(request.headers.get("content-length"));
  if (hasBody && Number.isFinite(declared) && declared > maxBytes) return tooLarge();
  let exceeded = false;
  let body: ReadableStream<Uint8Array> | undefined;
  if (hasBody) {
    let received = 0;
    body = request.body!.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          received += chunk.byteLength;
          if (received > maxBytes) {
            exceeded = true;
            controller.error(new Error("body too large"));
            return;
          }
          controller.enqueue(chunk);
        },
      }),
    );
  }
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, UPSTREAM_TIMEOUT_MS);
  const init: RequestInit & { duplex?: "half" } = {
    method: request.method,
    headers: buildUpstreamHeaders(request.headers),
    body,
    redirect: "manual",
    cache: "no-store",
    signal: controller.signal,
  };
  if (hasBody) init.duplex = "half";
  let upstream: Response;
  try {
    upstream = await fetch(`${origin}${path}`, init);
  } catch {
    if (exceeded) return tooLarge();
    // Only the error kind is logged: never the URL, headers or body.
    console.error(`api-proxy: upstream ${timedOut ? "timeout" : "unreachable"}`);
    return timedOut
      ? errorResponse(504, "UPSTREAM_TIMEOUT", "El servicio tardó demasiado en responder.")
      : errorResponse(502, "UPSTREAM_UNAVAILABLE", "El servicio no está disponible.");
  } finally {
    // The timeout covers only the start of the response, not the body.
    clearTimeout(timer);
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
