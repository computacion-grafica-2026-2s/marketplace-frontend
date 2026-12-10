import { apiFetch } from "./client";
import type {
  Order,
  Quotation,
  QuotationCreate,
  QuotationPage,
  QuotationStatus,
  QuotationStatusValue,
} from "./types";
/**
 * Requests a quotation (asynchronous, 202). The body has no price or quantity fields on purpose.
 * The progress of the returned quotation is shown by /quotations/{id}/progress.
 * Pass the same `idempotencyKey` when retrying the same request, so a lost response does not
 * create a second quotation.
 */
export function createQuotation(
  request: QuotationCreate,
  idempotencyKey?: string,
): Promise<QuotationStatus> {
  return apiFetch<QuotationStatus>("/quotations", {
    method: "POST",
    body: request,
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
  });
}
/** Lightweight status for polling. 404 for unknown ids and for quotations of other users. */
export function getQuotationStatus(id: string, signal?: AbortSignal): Promise<QuotationStatus> {
  return apiFetch<QuotationStatus>(`/quotations/${encodeURIComponent(id)}/status`, { signal });
}
/** Full detail. Money, durations and dates are decimal strings and ISO dates, shown as returned. */
export function getQuotation(id: string, signal?: AbortSignal): Promise<Quotation> {
  return apiFetch<Quotation>(`/quotations/${encodeURIComponent(id)}`, { signal });
}
export interface ListQuotationsParams {
  page?: number;
  pageSize?: number;
  status?: QuotationStatusValue;
}
/**
 * Confirms the order from the quotation page, with the owner's session (no email token needed).
 * Idempotent: a repeat returns the same order. Errors are the same as the link's (404, 409, 410).
 */
export function confirmQuotation(id: string, signal?: AbortSignal): Promise<Order> {
  return apiFetch<Order>(`/quotations/${encodeURIComponent(id)}/confirm`, {
    method: "POST",
    signal,
  });
}

/** The current user's quotations, newest first. */
export function listQuotations(
  params: ListQuotationsParams = {},
  signal?: AbortSignal,
): Promise<QuotationPage> {
  return apiFetch<QuotationPage>("/quotations", {
    query: { page: params.page, page_size: params.pageSize, status: params.status },
    signal,
  });
}
