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
export type QuotationStatus = components["schemas"]["QuotationStatus"];
