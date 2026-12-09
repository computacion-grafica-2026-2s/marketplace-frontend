// Relative on purpose: the browser talks to its own origin and the Next.js server proxies
// /api/v1/* to the backend (see src/lib/proxy/api-proxy.ts).
const DEFAULT_API_BASE_URL = "/api/v1";

/** Browser-safe API base URL (no trailing slash). Read lazily so tests can override it. */
export function getApiBaseUrl(): string {
  const value = process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL;
  return value.replace(/\/+$/, "");
}
