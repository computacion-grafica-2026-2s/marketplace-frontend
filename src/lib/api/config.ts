const DEFAULT_API_BASE_URL = "http://localhost:8000/api/v1";

/** Browser-safe API base URL (no trailing slash). Read lazily so tests can override it. */
export function getApiBaseUrl(): string {
  const value = process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL;
  return value.replace(/\/+$/, "");
}
