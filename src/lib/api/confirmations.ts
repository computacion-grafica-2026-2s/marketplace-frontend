import { apiFetch } from "./client";
import type { ConfirmationPreview, Order } from "./types";

/**
 * The confirmation token is a credential. It only appears in the request path built here: it is never
 * logged, never put in a message and never sent anywhere else.
 */
const path = (token: string) => `/confirmations/${encodeURIComponent(token)}`;

/** Read-only preview. It needs no session and never changes anything on the server. */
export function previewConfirmation(
  token: string,
  signal?: AbortSignal,
): Promise<ConfirmationPreview> {
  return apiFetch<ConfirmationPreview>(path(token), { auth: false, signal });
}

/** Confirms the order. Needs the owner's session. Idempotent: a repeat returns the same order. */
export function confirmOrder(token: string, signal?: AbortSignal): Promise<Order> {
  return apiFetch<Order>(path(token), { method: "POST", signal });
}
