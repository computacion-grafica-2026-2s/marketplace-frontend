/**
 * In-memory access token. Deliberately a module variable: it is never written to
 * localStorage, sessionStorage, cookies or the URL, and it is never logged.
 * The refresh token lives in an HttpOnly cookie managed by the backend.
 */
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function clearAccessToken(): void {
  accessToken = null;
}
