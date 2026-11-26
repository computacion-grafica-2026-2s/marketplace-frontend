import { http, HttpResponse } from "msw";
import type { ConfirmationPreview, Order, OrderPage } from "@/lib/api/types";
import { API, errorBody } from "./api-mock";
import { QUOTATION_ID, quotationFixture } from "./quotation-mock";

/** A recognisable fake token: the privacy tests search every console call for it. */
export const TOKEN = "Zq9-SECRETtoken_0123456789abcdefghijklmnopq";
export const ORDER_ID = "9d0f8a3c-1111-4222-8333-444455556666";

export function orderFixture(overrides: Partial<Order> = {}): Order {
  return {
    id: ORDER_ID,
    quotation_id: QUOTATION_ID,
    status: "CONFIRMED",
    confirmed_at: "2026-11-27T10:15:00Z",
    product_name: "Interior study",
    total_price: { amount: "248.60", currency: "USD" },
    estimated_delivery_date: "2026-12-09",
    ...overrides,
  };
}

export function previewFixture(overrides: Partial<ConfirmationPreview> = {}): ConfirmationPreview {
  return { quotation: quotationFixture(), can_confirm: true, reason: null, ...overrides };
}

export function orderPage(items: Order[], current = 1, pageSize = 10, total = items.length) {
  return { items, page: current, page_size: pageSize, total } satisfies OrderPage;
}

export type Reply =
  | { kind: "json"; status: number; body: unknown; headers?: Record<string, string> }
  | { kind: "network" };

export const ok = (body: unknown): Reply => ({ kind: "json", status: 200, body });
export const failure = (
  status: number,
  code: string,
  headers?: Record<string, string>,
  details: unknown[] = [],
): Reply => ({
  kind: "json",
  status,
  body: errorBody(code, `Technical message for ${code}.`, "corr-123", details as never),
  headers,
});

function respond(reply: Reply) {
  if (reply.kind === "network") return HttpResponse.error();
  return HttpResponse.json(reply.body as never, { status: reply.status, headers: reply.headers });
}

/** Handlers for the confirmation endpoints. `calls` records every request by method. */
export function confirmationHandlers(options: {
  preview?: Reply;
  confirm?: Reply;
  /** Delay of the POST answer, to keep the request in flight during a double click. */
  confirmDelayMs?: number;
}) {
  const calls = { GET: 0, POST: 0 };
  const handlers = [
    http.get(`${API}/confirmations/:token`, () => {
      calls.GET++;
      return respond(options.preview ?? ok(previewFixture()));
    }),
    http.post(`${API}/confirmations/:token`, async () => {
      calls.POST++;
      if (options.confirmDelayMs) {
        await new Promise((resolve) => setTimeout(resolve, options.confirmDelayMs));
      }
      return respond(options.confirm ?? ok(orderFixture()));
    }),
  ];
  return { handlers, calls };
}

/** Handlers for GET /orders and GET /orders/{id}. */
export function orderHandlers(options: {
  order?: Order;
  pages?: Record<number, OrderPage>;
  quotationDisclaimer?: string | null;
}) {
  const requests: string[] = [];
  const handlers = [
    http.get(`${API}/orders`, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url.search);
      const current = Number(url.searchParams.get("page") ?? "1");
      return HttpResponse.json(options.pages?.[current] ?? orderPage([]));
    }),
    http.get(`${API}/orders/:id`, ({ params }) => {
      if (!options.order || params.id !== options.order.id) {
        return HttpResponse.json(errorBody("NOT_FOUND", "Resource not found."), { status: 404 });
      }
      return HttpResponse.json(options.order);
    }),
    http.get(`${API}/quotations/:id`, () =>
      options.quotationDisclaimer === undefined
        ? HttpResponse.json(quotationFixture({ order_id: options.order?.id ?? null }))
        : HttpResponse.json(
            quotationFixture({ estimate_disclaimer: options.quotationDisclaimer ?? "" }),
          ),
    ),
  ];
  return { handlers, requests };
}
