import { getApiBaseUrl } from "./config";
import { ApiError, isApiError, networkError, parseErrorEnvelope } from "./errors";
import { clearAccessToken, getAccessToken, setAccessToken } from "./token-store";
import type { TokenResponse } from "./types";

export type QueryValue = string | number | boolean | null | undefined;

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** JSON body. Money and quantities must already be decimal strings. */
  body?: unknown;
  query?: Record<string, QueryValue>;
  /** Attach the access token and refresh once on 401. Default true. */
  auth?: boolean;
  /** Use "include" only for requests that rely on the refresh cookie. */
  credentials?: RequestCredentials;
  /** Extra request headers, for example Idempotency-Key. */
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Called with the final response of a successful request, for headers such as `Date`. */
  onResponse?: (response: Response) => void;
}

let sessionExpiredHandler: (() => void) | null = null;
let refreshInFlight: Promise<string> | null = null;

/** Called when the refresh attempt fails, meaning the user must log in again. */
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = `${getApiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function send(path: string, options: ApiRequestOptions, useToken: boolean) {
  const headers: Record<string, string> = { ...options.headers, Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  const token = useToken ? getAccessToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(buildUrl(path, options.query), {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: options.credentials ?? "same-origin",
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw networkError();
  }
}

async function readJson(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

async function toError(response: Response): Promise<ApiError> {
  const body = await readJson(response);
  return parseErrorEnvelope(response.status, body, response.headers.get("Retry-After"));
}

/**
 * Exchanges the HttpOnly refresh cookie for a new access token and stores it in memory.
 * Concurrent callers share a single request.
 */
export function refreshAccessToken(): Promise<string> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const response = await send(
        "/auth/refresh",
        { method: "POST", credentials: "include" },
        false,
      );
      if (!response.ok) throw await toError(response);
      const data = (await readJson(response)) as TokenResponse | undefined;
      if (!data || typeof data.access_token !== "string") {
        throw parseErrorEnvelope(response.status, undefined);
      }
      setAccessToken(data.access_token);
      return data.access_token;
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

function expireSession(): void {
  clearAccessToken();
  sessionExpiredHandler?.();
}

/**
 * The single typed fetch wrapper. Attaches the bearer token, refreshes it once on 401
 * and retries the request once, and converts error envelopes into ApiError.
 * Never logs tokens, request bodies or response bodies.
 */
export async function apiFetch<T = void>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const auth = options.auth ?? true;
  let response = await send(path, options, auth);

  if (response.status === 401 && auth) {
    const original = await toError(response);
    try {
      await refreshAccessToken();
    } catch (error) {
      // Only a rejected refresh ends the session. A network failure keeps it.
      if (isApiError(error) && error.status !== 0) expireSession();
      throw original;
    }
    response = await send(path, options, true);
    if (response.status === 401) {
      expireSession();
      throw await toError(response);
    }
  }

  if (!response.ok) throw await toError(response);
  options.onResponse?.(response);
  return (await readJson(response)) as T;
}
