import type { components } from "./schema";

/** Types come from the generated OpenAPI schema. Do not hand-write contract types. */
export type User = components["schemas"]["User"];
export type TokenResponse = components["schemas"]["TokenResponse"];
export type RegisterRequest = components["schemas"]["RegisterRequest"];
export type LoginRequest = components["schemas"]["LoginRequest"];
/**
 * The live backend sends null for absent optional values, while the draft marks them optional.
 * These helpers accept both, so the draft types stay the source and only nullability is added.
 */
type OrNull<T, K extends keyof T> = Omit<T, K> & { [P in K]?: T[P] | null };
export type Product = OrNull<
  components["schemas"]["Product"],
  "description" | "category" | "image_reference"
>;
export type ProductParameter = OrNull<
  components["schemas"]["ProductParameter"],
  "unit" | "options"
>;
export type ConfigurationRequest = components["schemas"]["ConfigurationRequest"];
export type ConfigurationValidation = components["schemas"]["ConfigurationValidation"];
export type Destination = components["schemas"]["Destination"];
export type QuotationCreate = components["schemas"]["QuotationCreate"];
export type QuotationStatusValue = components["schemas"]["QuotationStatusValue"];
/** Live backend: progress_step and failure_reason are always present, null when not set. */
export type QuotationStatus = OrNull<
  components["schemas"]["QuotationStatus"],
  "progress_step" | "failure_reason"
>;
export type StageDurations = components["schemas"]["StageDurations"];
/**
 * The draft marks every quotation field optional. The live backend always sends them, with null
 * for a price, durations or product that are not available yet (and [] for the breakdown).
 * The code treats both the same way.
 */
export type Money = Required<components["schemas"]["Money"]>;
export type PriceLine = Required<
  NonNullable<components["schemas"]["Quotation"]["price_breakdown"]>[number]
>;
export type Quotation = Required<
  Omit<
    components["schemas"]["Quotation"],
    | "product"
    | "total_price"
    | "stage_durations"
    | "estimated_delivery_date"
    | "order_id"
    | "price_breakdown"
  >
> & {
  product: Product | null;
  total_price: Money | null;
  price_breakdown: PriceLine[];
  stage_durations: Required<StageDurations> | null;
  estimated_delivery_date: string | null;
  order_id: string | null;
};
export type QuotationPage = Required<Omit<components["schemas"]["QuotationPage"], "items">> & {
  items: Quotation[];
};

/**
 * The draft Order has four fields. The live backend adds a product name, the total and the delivery
 * date copied from the quotation (null when the quotation has none). All are shown as returned.
 */
export type Order = Required<components["schemas"]["Order"]> & {
  product_name?: string | null;
  total_price?: Money | null;
  estimated_delivery_date?: string | null;
};
export type OrderStatusValue = Order["status"];
export type OrderPage = Required<Omit<components["schemas"]["OrderPage"], "items">> & {
  items: Order[];
};
/** `reason` is null while the quotation can be confirmed and "ALREADY_CONFIRMED" once an order exists. */
export interface ConfirmationPreview {
  quotation: Quotation;
  can_confirm: boolean;
  reason?: string | null;
}
