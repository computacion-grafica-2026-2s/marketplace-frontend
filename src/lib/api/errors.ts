export interface ApiErrorDetail {
  field?: string;
  issue?: string;
}

export interface ApiErrorInit {
  status: number;
  code: string;
  message: string;
  correlationId?: string;
  details?: ApiErrorDetail[];
  retryAfterSeconds?: number;
}

/** Error raised for every non-2xx API response and for network failures (status 0). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly correlationId?: string;
  readonly details: ApiErrorDetail[];
  readonly retryAfterSeconds?: number;

  constructor(init: ApiErrorInit) {
    super(init.message);
    this.name = "ApiError";
    this.status = init.status;
    this.code = init.code;
    this.correlationId = init.correlationId;
    this.details = init.details ?? [];
    this.retryAfterSeconds = init.retryAfterSeconds;
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseDetails(value: unknown): ApiErrorDetail[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((item) => ({
    field: typeof item.field === "string" ? item.field : undefined,
    issue: typeof item.issue === "string" ? item.issue : undefined,
  }));
}

/**
 * Builds an ApiError from a response body shaped as
 * {"error": {"code", "message", "correlation_id", "details"}}.
 * Falls back to a generic error when the body is not the envelope.
 */
export function parseErrorEnvelope(status: number, body: unknown, retryAfter?: string | null) {
  const retry = retryAfter ? Number.parseInt(retryAfter, 10) : Number.NaN;
  const retryAfterSeconds = Number.isFinite(retry) ? retry : undefined;
  const envelope = isRecord(body) && isRecord(body.error) ? body.error : undefined;
  if (envelope && typeof envelope.code === "string" && typeof envelope.message === "string") {
    return new ApiError({
      status,
      code: envelope.code,
      message: envelope.message,
      correlationId:
        typeof envelope.correlation_id === "string" ? envelope.correlation_id : undefined,
      details: parseDetails(envelope.details),
      retryAfterSeconds,
    });
  }
  return new ApiError({
    status,
    code: "UNEXPECTED_RESPONSE",
    message: `El servidor devolvió una respuesta inesperada (HTTP ${status}).`,
    retryAfterSeconds,
  });
}

export function networkError(): ApiError {
  return new ApiError({
    status: 0,
    code: "NETWORK_ERROR",
    message: "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
  });
}
