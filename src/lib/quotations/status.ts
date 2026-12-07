import type { QuotationStatusValue } from "@/lib/api/types";
/** Customer-facing label of every status (history badges and detail header). */
export const STATUS_LABEL: Record<QuotationStatusValue, string> = {
  PENDING: "Pendiente",
  CALCULATING: "Calculando",
  GENERATING_CAD: "Generando plano CAD",
  GENERATING_PDF: "Generando PDF",
  SENDING_EMAIL: "Enviando correo",
  SENT: "Enviada",
  ACCEPTED: "Aceptada",
  EXPIRED: "Vencida",
  FAILED: "Fallida",
  REQUIRES_REVIEW: "En revisión",
};
/** Visual tone of the badge. The label is always shown too, so colour is never the only signal. */
export type StatusTone = "progress" | "success" | "warning" | "error" | "neutral";
export const STATUS_TONE: Record<QuotationStatusValue, StatusTone> = {
  PENDING: "progress",
  CALCULATING: "progress",
  GENERATING_CAD: "progress",
  GENERATING_PDF: "progress",
  SENDING_EMAIL: "progress",
  SENT: "success",
  ACCEPTED: "success",
  EXPIRED: "neutral",
  FAILED: "error",
  REQUIRES_REVIEW: "warning",
};
/** The API sends no further changes in these states, so polling stops. */
const TERMINAL: ReadonlySet<QuotationStatusValue> = new Set([
  "SENT",
  "ACCEPTED",
  "EXPIRED",
  "FAILED",
  "REQUIRES_REVIEW",
]);
export function isTerminalStatus(status: QuotationStatusValue): boolean {
  return TERMINAL.has(status);
}
/** The six steps of the progress indicator, in order. */
export const PROGRESS_STEPS: readonly { status: QuotationStatusValue; label: string }[] = [
  { status: "PENDING", label: "Solicitud recibida" },
  { status: "CALCULATING", label: "Calculando precio y entrega" },
  { status: "GENERATING_CAD", label: "Generando plano CAD" },
  { status: "GENERATING_PDF", label: "Generando PDF de la cotización" },
  { status: "SENDING_EMAIL", label: "Enviando correo" },
  { status: "SENT", label: "Enviada" },
];
/** Index of the status in PROGRESS_STEPS, or -1 when it is not part of the happy path. */
export function progressStepIndex(status: QuotationStatusValue): number {
  return PROGRESS_STEPS.findIndex((step) => step.status === status);
}
