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
    title: "Este pedido ya está confirmado",
    body: "Ya confirmaste esta cotización. No necesitas hacer nada más.",
    action: "quotations",
    final: true,
  },
  QUOTATION_EXPIRED: {
    title: "Esta cotización está vencida",
    body: "Las cotizaciones son válidas por un tiempo limitado y los precios pueden haber cambiado. Por favor, solicita una nueva cotización.",
    action: "new-quotation",
    final: true,
  },
  TOKEN_REVOKED: {
    title: "Este enlace ya no está activo",
    body: "Se envió un enlace de confirmación más reciente para esta cotización, o este fue cancelado. Usa el último correo que te enviamos, o solicita una nueva cotización.",
    action: "new-quotation",
    final: true,
  },
  INVALID_STATUS: {
    title: "Esta cotización no se puede confirmar",
    body: "La cotización ya no está en un estado que se pueda confirmar. Por favor, solicita una nueva cotización.",
    action: "new-quotation",
    final: true,
  },
  INSUFFICIENT_STOCK: {
    title: "No tenemos materiales suficientes en este momento",
    body: "Tu pedido no se realizó y no se reservó ni se cobró nada. Puedes solicitar una nueva cotización más adelante, cuando los materiales estén disponibles.",
    action: "new-quotation",
    final: true,
  },
  NOT_VALID: {
    title: "Este enlace no es válido",
    body: "Este enlace no es válido o pertenece a otra cuenta. Si tienes varias cuentas, inicia sesión con la que solicitó la cotización.",
    action: "home",
    final: true,
  },
  LOGIN_REQUIRED: {
    title: "Inicia sesión para confirmar",
    body: "Solo la cuenta que solicitó esta cotización puede confirmarla. Tu pedido aún no se ha realizado.",
    action: "login",
    final: false,
  },
  RATE_LIMITED: {
    title: "Demasiadas solicitudes",
    body: "Espera un momento antes de intentarlo de nuevo.",
    action: "retry",
    final: false,
  },
  NETWORK: {
    title: "No pudimos conectar con el servidor",
    body: "Revisa tu conexión e inténtalo de nuevo. Tu pedido no se ha realizado a menos que veas una confirmación.",
    action: "retry",
    final: false,
  },
  UNKNOWN: {
    title: "Algo salió mal",
    body: "No pudimos completar tu solicitud. Por favor, inténtalo de nuevo en unos minutos.",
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
