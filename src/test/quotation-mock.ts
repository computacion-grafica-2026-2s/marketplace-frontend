import { http, HttpResponse } from "msw";
import type {
  ProductParameter,
  Quotation,
  QuotationPage,
  QuotationStatus,
  QuotationStatusValue,
} from "@/lib/api/types";
import { API, errorBody } from "./api-mock";
export const QUOTATION_ID = "5b3e7c52-96c1-4c25-9b0e-6a1a0f3a1111";
export const PRODUCT_ID = "49646096-de4f-4813-9975-ebf75121cfd0";
export function statusFixture(
  status: QuotationStatusValue,
  overrides: Partial<QuotationStatus> = {},
): QuotationStatus {
  return {
    id: QUOTATION_ID,
    status,
    progress_step: 1,
    failure_reason: null,
    expires_at: "2026-12-03T04:08:24.667895Z",
    updated_at: "2026-11-26T04:08:25.588450Z",
    ...overrides,
  };
}
/** What the live backend returns for INTERIOR_STUDY with table_width 1200 and destination CO. */
export function quotationFixture(overrides: Partial<Quotation> = {}): Quotation {
  return {
    id: QUOTATION_ID,
    product: {
      id: PRODUCT_ID,
      code: "INTERIOR_STUDY",
      name: "Interior study",
      description: "PLACEHOLDER product",
      category: "PLACEHOLDER",
      image_reference: null,
    },
    status: "SENT",
    configuration: { has_drawer: false, table_width: "1200", wood_finish: "oak" },
    total_price: { amount: "248.60", currency: "USD" },
    price_breakdown: [
      { label: "Materials", amount: "43.60" },
      { label: "Manufacturing", amount: "160.00" },
      { label: "Assembly", amount: "20.00" },
      { label: "Packaging", amount: "10.00" },
      { label: "Transport", amount: "15.00" },
      { label: "Overhead", amount: "0.00" },
      { label: "Margin", amount: "0.00" },
      { label: "Tax", amount: "0.00" },
    ],
    stage_durations: {
      procurement: "0",
      fabrication: "5",
      assembly: "1",
      packaging: "1",
      transportation: "3",
      total: "10",
    },
    estimate_status: "AVAILABLE",
    estimated_delivery_date: "2026-12-09",
    estimate_disclaimer:
      "Planning estimate in working days, not a carrier commitment. Transportation time is counted in working days as an approximation.",
    created_at: "2026-11-26T04:08:24.667895Z",
    expires_at: "2026-12-03T04:08:24.667895Z",
    order_id: null,
    can_confirm: true,
    ...overrides,
  };
}
export const definitionsFixture: ProductParameter[] = [
  {
    name: "wood_finish",
    display_name: "Wood finish",
    data_type: "ENUM",
    default_value: "oak",
    min_value: null,
    max_value: null,
    step_value: null,
    unit: null,
    options: [
      { value: "oak", label: "Oak" },
      { value: "walnut", label: "Walnut" },
    ],
    is_required: true,
    display_order: 20,
  },
  {
    name: "table_width",
    display_name: "Table width",
    data_type: "NUMBER",
    default_value: "1200",
    min_value: "800",
    max_value: "2000",
    step_value: "10",
    unit: "mm",
    options: null,
    is_required: true,
    display_order: 10,
  },
  {
    name: "has_drawer",
    display_name: "Drawer",
    data_type: "BOOLEAN",
    default_value: false,
    min_value: null,
    max_value: null,
    step_value: null,
    unit: null,
    options: null,
    is_required: false,
    display_order: 30,
  },
];
export function page(items: Quotation[], current = 1, pageSize = 10, total = items.length) {
  return { items, page: current, page_size: pageSize, total } satisfies QuotationPage;
}
/** Handlers for the quotation endpoints. `definitions: null` makes the parameters call fail. */
export function quotationHandlers(options: {
  quotation?: Quotation;
  definitions?: ProductParameter[] | null;
  pages?: Record<number, QuotationPage>;
}) {
  const requests: string[] = [];
  const handlers = [
    http.get(`${API}/quotations`, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url.search);
      const current = Number(url.searchParams.get("page") ?? "1");
      return HttpResponse.json(options.pages?.[current] ?? page([]));
    }),
    http.get(`${API}/quotations/:id`, ({ params }) => {
      if (!options.quotation || params.id !== options.quotation.id) {
        return HttpResponse.json(errorBody("NOT_FOUND", "Resource not found."), { status: 404 });
      }
      return HttpResponse.json(options.quotation);
    }),
    http.get(`${API}/products/:id/parameters`, () =>
      options.definitions === null || options.definitions === undefined
        ? HttpResponse.json(errorBody("INTERNAL_ERROR", "Unexpected error."), { status: 500 })
        : HttpResponse.json(options.definitions),
    ),
  ];
  return { handlers, requests };
}
