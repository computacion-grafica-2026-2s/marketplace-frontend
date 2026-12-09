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
export function getProductModel(
  productId: string,
  configuration: Record<string, string | boolean>,
  signal?: AbortSignal,
): Promise<ProductModel> {
  return apiFetch<ProductModel>(`/products/${encodeURIComponent(productId)}/model`, {
    method: "POST",
    body: { configuration },
    signal,
  });
}
