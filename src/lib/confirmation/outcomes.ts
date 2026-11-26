import { isApiError } from "@/lib/api/errors";

/**
 * Every way the confirmation page can end, and the customer copy for each one. This is the only place
 * that maps API outcomes to sentences. Codes and technical messages are never displayed, and an
 * unknown code gets the generic UNKNOWN copy.
 */
export type OutcomeKey =
  | "ALREADY_CONFIRMED"
  | "QUOTATION_EXPIRED"
  | "TOKEN_REVOKED"
  | "INVALID_STATUS"
  | "INSUFFICIENT_STOCK"
  | "NOT_VALID"
  | "LOGIN_REQUIRED"
  | "RATE_LIMITED"
  | "NETWORK"
  | "UNKNOWN";

export interface OutcomeCopy {
  title: string;
  body: string;
  /** What the page offers next. */
  action: "retry" | "login" | "new-quotation" | "quotations" | "home" | "none";
  /** The outcome ends the flow: the confirm button is not shown again. */
  final: boolean;
}

export const OUTCOMES: Record<OutcomeKey, OutcomeCopy> = {
  ALREADY_CONFIRMED: {
    title: "This order is already confirmed",
    body: "You have already confirmed this quotation. Nothing else is needed.",
    action: "quotations",
    final: true,
  },
  QUOTATION_EXPIRED: {
    title: "This quotation has expired",
    body: "Quotations are valid for a limited time and prices may have changed. Please request a new quotation.",
    action: "new-quotation",
    final: true,
  },
  TOKEN_REVOKED: {
    title: "This link is no longer active",
    body: "A newer confirmation link was sent for this quotation, or this one was cancelled. Use the most recent email we sent you, or request a new quotation.",
    action: "new-quotation",
    final: true,
  },
  INVALID_STATUS: {
    title: "This quotation cannot be confirmed",
    body: "The quotation is no longer in a state that can be confirmed. Please request a new quotation.",
    action: "new-quotation",
    final: true,
  },
  INSUFFICIENT_STOCK: {
    title: "We do not have enough materials right now",
    body: "Your order was not placed and nothing was reserved or charged. You can request a new quotation later, when the materials are available.",
    action: "new-quotation",
    final: true,
  },
  NOT_VALID: {
    title: "This link is not valid",
    body: "This link is not valid or it belongs to another account. If you have several accounts, log in with the one that requested the quotation.",
    action: "home",
    final: true,
  },
  LOGIN_REQUIRED: {
    title: "Please log in to confirm",
    body: "Only the account that requested this quotation can confirm it. Your order has not been placed yet.",
    action: "login",
    final: false,
  },
  RATE_LIMITED: {
    title: "Too many requests",
    body: "Please wait a moment before trying again.",
    action: "retry",
    final: false,
  },
  NETWORK: {
    title: "We could not reach the server",
    body: "Check your connection and try again. Your order has not been placed unless you see a confirmation.",
    action: "retry",
    final: false,
  },
  UNKNOWN: {
    title: "Something went wrong",
    body: "We could not complete your request. Please try again in a few minutes.",
    action: "retry",
    final: false,
  },
};

/** Maps an error from the confirmation endpoints to an outcome. Never throws and never reads the token. */
export function outcomeForError(error: unknown): OutcomeKey {
  if (!isApiError(error)) return "UNKNOWN";
  if (error.status === 0) return "NETWORK";
  if (error.status === 429) return "RATE_LIMITED";
  if (error.status === 401) return "LOGIN_REQUIRED";
  if (error.status === 404) return "NOT_VALID";
  switch (error.code) {
    case "QUOTATION_EXPIRED":
    case "TOKEN_REVOKED":
    case "INVALID_STATUS":
    case "INSUFFICIENT_STOCK":
      return error.code;
    default:
      return "UNKNOWN";
  }
}

/** The reason the preview gives when the quotation cannot be confirmed (a stable code, never shown). */
export function outcomeForReason(reason: string | null | undefined): OutcomeKey {
  return reason === "ALREADY_CONFIRMED" ? "ALREADY_CONFIRMED" : "UNKNOWN";
}
