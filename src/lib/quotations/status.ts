import type { QuotationStatusValue } from "@/lib/api/types";
/** Customer-facing label of every status (history badges and detail header). */
export const STATUS_LABEL: Record<QuotationStatusValue, string> = {
  PENDING: "Queued",
  CALCULATING: "Calculating",
  GENERATING_CAD: "Preparing drawing",
  GENERATING_PDF: "Preparing PDF",
  SENDING_EMAIL: "Sending email",
  SENT: "Sent",
  ACCEPTED: "Accepted",
  EXPIRED: "Expired",
  FAILED: "Failed",
  REQUIRES_REVIEW: "Under review",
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
  { status: "PENDING", label: "Request received" },
  { status: "CALCULATING", label: "Calculating price and delivery" },
  { status: "GENERATING_CAD", label: "Preparing technical drawing" },
  { status: "GENERATING_PDF", label: "Preparing quotation PDF" },
  { status: "SENDING_EMAIL", label: "Sending email" },
  { status: "SENT", label: "Sent" },
];
/** Index of the status in PROGRESS_STEPS, or -1 when it is not part of the happy path. */
export function progressStepIndex(status: QuotationStatusValue): number {
  return PROGRESS_STEPS.findIndex((step) => step.status === status);
}
