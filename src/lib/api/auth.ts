import { apiFetch, refreshAccessToken } from "./client";
import { clearAccessToken, getAccessToken, setAccessToken } from "./token-store";
import type { LoginRequest, RegisterRequest, TokenResponse, User } from "./types";

export function register(request: RegisterRequest): Promise<User> {
  return apiFetch<User>("/auth/register", { method: "POST", body: request, auth: false });
}

/** Logs in, keeps the access token in memory only, and returns the current user. */
export async function login(request: LoginRequest): Promise<User> {
  const token = await apiFetch<TokenResponse>("/auth/login", {
    method: "POST",
    body: request,
    auth: false,
    credentials: "include",
  });
  setAccessToken(token.access_token);
  return getMe();
}

export function getMe(): Promise<User> {
  return apiFetch<User>("/auth/me");
}

/** Revokes the refresh cookie on the server. The local token is cleared even if the call fails. */
export async function logout(): Promise<void> {
  try {
    await apiFetch("/auth/logout", { method: "POST", credentials: "include" });
  } finally {
    clearAccessToken();
  }
}

/** Restores a session from the refresh cookie. Returns null when there is no valid session. */
export async function restoreSession(): Promise<User | null> {
  let restored: string | null = null;
  try {
    restored = await refreshAccessToken();
    return await getMe();
  } catch {
    // Only clear the token this restore set. A login that finished in the meantime keeps its own.
    if (getAccessToken() === restored) clearAccessToken();
    return null;
  }
}
