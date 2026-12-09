import { apiFetch } from "./client";
import type { ConfigurationValidation, Product, ProductModel, ProductParameter } from "./types";
/** Numeric parameter values and limits are canonical decimal strings. Never convert them. */
export function listProducts(signal?: AbortSignal): Promise<Product[]> {
  return apiFetch<Product[]>("/products", { signal });
}
/** 404 for unknown, inactive or COMPONENT products. */
export function getProduct(productId: string, signal?: AbortSignal): Promise<Product> {
  return apiFetch<Product>(`/products/${encodeURIComponent(productId)}`, { signal });
}
/** Definitions ordered by display_order, used to render the configurator. */
export function listProductParameters(
  productId: string,
  signal?: AbortSignal,
): Promise<ProductParameter[]> {
  return apiFetch<ProductParameter[]>(`/products/${encodeURIComponent(productId)}/parameters`, {
    signal,
  });
}
/**
 * Asks the server to validate a configuration. Numeric values must be sent as decimal strings.
 * Invalid configurations come back as a normal 200 with `valid: false` and per-parameter errors.
 */
export function validateConfiguration(
  productId: string,
  configuration: Record<string, string | boolean>,
  signal?: AbortSignal,
): Promise<ConfigurationValidation> {
  return apiFetch<ConfigurationValidation>(
    `/products/${encodeURIComponent(productId)}/validate-configuration`,
    { method: "POST", body: { configuration }, signal },
  );
}

/**
 * Presigned GLB and poster URLs for a configuration. The URLs expire (see `expires_at`).
 * 404 `MODEL_NOT_AVAILABLE` means there is no 3D model for this product or combination, and
 * 503 `MODEL_SERVICE_UNAVAILABLE` means the catalog could not be read right now.
 */
export async function getProductModel(
  productId: string,
  configuration: Record<string, string | boolean>,
  signal?: AbortSignal,
): Promise<ProductModel> {
  return (await fetchProductModel(productId, configuration, signal)).model;
}

/** The server clock as seen when a response arrived, to correct a wrong client clock. */
export interface ServerClock {
  /** Server time in ms since the epoch, from the `Date` response header (1 s resolution). */
  serverNow: number;
  /** Client `Date.now()` when the response arrived. */
  receivedAt: number;
}

/**
 * The `Date` header as a clock reading, or null when it is absent or invalid. A cross-origin
 * response only exposes `Date` when the server lists it in `Access-Control-Expose-Headers`.
 */
export function serverClockFrom(response: Response, receivedAt: number): ServerClock | null {
  const header = response.headers.get("Date");
  const serverNow = header ? Date.parse(header) : Number.NaN;
  return Number.isNaN(serverNow) ? null : { serverNow, receivedAt };
}

/** Like `getProductModel`, plus the server clock reading when the response has a `Date` header. */
export async function fetchProductModel(
  productId: string,
  configuration: Record<string, string | boolean>,
  signal?: AbortSignal,
): Promise<{ model: ProductModel; clock: ServerClock | null }> {
  let clock: ServerClock | null = null;
  const model = await apiFetch<ProductModel>(`/products/${encodeURIComponent(productId)}/model`, {
    method: "POST",
    body: { configuration },
    // The endpoint authenticates with the in-memory bearer token and never reads cookies, so no
    // cookie is sent. The refresh after a 401 is a separate request (`refreshAccessToken`) that
    // sets its own `credentials: "include"`, so omitting them here does not affect it.
    credentials: "omit",
    signal,
    onResponse: (response) => {
      clock = serverClockFrom(response, Date.now());
    },
  });
  return { model, clock };
}
