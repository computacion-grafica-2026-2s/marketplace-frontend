import { apiFetch } from "./client";
import type { QuotationCreate, QuotationStatus } from "./types";
/**
 * Requests a quotation (asynchronous, 202). The body has no price or quantity fields on purpose.
 * The progress of the returned quotation is shown by the quotation progress page (task F3).
 */
export function createQuotation(request: QuotationCreate): Promise<QuotationStatus> {
  return apiFetch<QuotationStatus>("/quotations", { method: "POST", body: request });
}
