import { apiFetch } from "./client";
import type {
  AdminOrderPage,
  AdminOrderResponse,
  AdminParameterResponse,
  AdminProductDetail,
  AdminProductPage,
  AdminQuotationDetail,
  AdminQuotationPage,
  AuditLogPage,
  ComponentCreate,
  ComponentInputCreate,
  ComponentInputResponse,
  ComponentResponse,
  ComponentUpdate,
  DependencyCreate,
  DependencyResponse,
  InventoryAdjust,
  InventoryResponse,
  JobPage,
  JobResponse,
  MaterialAdminPage,
  MaterialAdminResponse,
  MaterialCreate,
  MaterialUpdate,
  OperationCreate,
  OperationMaterialCreate,
  OperationMaterialResponse,
  OperationMaterialUpdate,
  OperationResponse,
  OperationUpdate,
  OrderStatusUpdate,
  ParameterCreate,
  ParameterUpdate,
  PriceCreate,
  PricePage,
  PriceResponse,
  PricingParameterCreate,
  PricingParameterHistory,
  PricingParameterList,
  PricingParameterResponse,
  ProductCreate,
  ProductionStructure,
  ProductUpdate,
  QuotationStatus,
  StockReconciliationReport,
  TransportRatePut,
  TransportRateResponse,
} from "./types";

/* -------------------------------------------------------------------------- */
/* Materials & append-only prices                                             */
/* -------------------------------------------------------------------------- */

export function listAdminMaterials(
  params: { page?: number; pageSize?: number; isActive?: boolean } = {},
  signal?: AbortSignal,
): Promise<MaterialAdminPage> {
  return apiFetch<MaterialAdminPage>("/admin/materials", {
    query: { page: params.page, page_size: params.pageSize, is_active: params.isActive },
    signal,
  });
}

export function createMaterial(body: MaterialCreate): Promise<MaterialAdminResponse> {
  return apiFetch<MaterialAdminResponse>("/admin/materials", { method: "POST", body });
}

export function updateMaterial(
  materialId: string,
  body: MaterialUpdate,
): Promise<MaterialAdminResponse> {
  return apiFetch<MaterialAdminResponse>(`/admin/materials/${encodeURIComponent(materialId)}`, {
    method: "PATCH",
    body,
  });
}

export function listMaterialPrices(
  materialId: string,
  params: { page?: number; pageSize?: number } = {},
  signal?: AbortSignal,
): Promise<PricePage> {
  return apiFetch<PricePage>(`/admin/materials/${encodeURIComponent(materialId)}/prices`, {
    query: { page: params.page, page_size: params.pageSize },
    signal,
  });
}

export function createMaterialPrice(body: PriceCreate): Promise<PriceResponse> {
  return apiFetch<PriceResponse>("/admin/prices", { method: "POST", body });
}

/* -------------------------------------------------------------------------- */
/* Inventory & reconciliation                                                 */
/* -------------------------------------------------------------------------- */

export function adjustInventory(
  materialId: string,
  body: InventoryAdjust,
): Promise<InventoryResponse> {
  return apiFetch<InventoryResponse>(`/admin/inventory/${encodeURIComponent(materialId)}`, {
    method: "PATCH",
    body,
  });
}

export function getStockReconciliation(signal?: AbortSignal): Promise<StockReconciliationReport> {
  return apiFetch<StockReconciliationReport>("/admin/reports/stock-reconciliation", { signal });
}

/* -------------------------------------------------------------------------- */
/* Transport rates & pricing parameters                                       */
/* -------------------------------------------------------------------------- */

export function listTransportRates(signal?: AbortSignal): Promise<TransportRateResponse[]> {
  return apiFetch<TransportRateResponse[]>("/admin/transport-rates", { signal });
}

export function upsertTransportRate(body: TransportRatePut): Promise<TransportRateResponse> {
  return apiFetch<TransportRateResponse>("/admin/transport-rates", { method: "PUT", body });
}

export function listPricingParameters(signal?: AbortSignal): Promise<PricingParameterList> {
  return apiFetch<PricingParameterList>("/admin/pricing-parameters", { signal });
}

export function createPricingParameter(
  body: PricingParameterCreate,
): Promise<PricingParameterResponse> {
  return apiFetch<PricingParameterResponse>("/admin/pricing-parameters", { method: "POST", body });
}

export type { PricingParameterHistory };

/* -------------------------------------------------------------------------- */
/* Products, parameters & production structure                                */
/* -------------------------------------------------------------------------- */

export function listAdminProducts(
  params: {
    page?: number;
    pageSize?: number;
    productType?: string;
    isActive?: boolean;
  } = {},
  signal?: AbortSignal,
): Promise<AdminProductPage> {
  return apiFetch<AdminProductPage>("/admin/products", {
    query: {
      page: params.page,
      page_size: params.pageSize,
      product_type: params.productType,
      is_active: params.isActive,
    },
    signal,
  });
}

export function getAdminProduct(
  productId: string,
  signal?: AbortSignal,
): Promise<AdminProductDetail> {
  return apiFetch<AdminProductDetail>(`/admin/products/${encodeURIComponent(productId)}`, {
    signal,
  });
}

export function createAdminProduct(body: ProductCreate): Promise<AdminProductDetail> {
  return apiFetch<AdminProductDetail>("/admin/products", { method: "POST", body });
}

export function updateAdminProduct(
  productId: string,
  body: ProductUpdate,
): Promise<AdminProductDetail> {
  return apiFetch<AdminProductDetail>(`/admin/products/${encodeURIComponent(productId)}`, {
    method: "PATCH",
    body,
  });
}

export function createParameter(
  productId: string,
  body: ParameterCreate,
): Promise<AdminParameterResponse> {
  return apiFetch<AdminParameterResponse>(
    `/admin/products/${encodeURIComponent(productId)}/parameters`,
    { method: "POST", body },
  );
}

export function updateParameter(
  productId: string,
  parameterId: string,
  body: ParameterUpdate,
): Promise<AdminParameterResponse> {
  return apiFetch<AdminParameterResponse>(
    `/admin/products/${encodeURIComponent(productId)}/parameters/${encodeURIComponent(parameterId)}`,
    { method: "PATCH", body },
  );
}

export function deleteParameter(productId: string, parameterId: string): Promise<void> {
  return apiFetch<void>(
    `/admin/products/${encodeURIComponent(productId)}/parameters/${encodeURIComponent(parameterId)}`,
    { method: "DELETE" },
  );
}

export function getProductionStructure(
  productId: string,
  signal?: AbortSignal,
): Promise<ProductionStructure> {
  return apiFetch<ProductionStructure>(
    `/admin/products/${encodeURIComponent(productId)}/production`,
    { signal },
  );
}

export function createOperation(
  productId: string,
  body: OperationCreate,
): Promise<OperationResponse> {
  return apiFetch<OperationResponse>(
    `/admin/products/${encodeURIComponent(productId)}/operations`,
    { method: "POST", body },
  );
}

export function updateOperation(
  operationId: string,
  body: OperationUpdate,
): Promise<OperationResponse> {
  return apiFetch<OperationResponse>(`/admin/operations/${encodeURIComponent(operationId)}`, {
    method: "PATCH",
    body,
  });
}

export function deleteOperation(operationId: string): Promise<void> {
  return apiFetch<void>(`/admin/operations/${encodeURIComponent(operationId)}`, {
    method: "DELETE",
  });
}

export function createDependency(body: DependencyCreate): Promise<DependencyResponse> {
  return apiFetch<DependencyResponse>("/admin/operation-dependencies", { method: "POST", body });
}

export function deleteDependency(dependencyId: string): Promise<void> {
  return apiFetch<void>(`/admin/operation-dependencies/${encodeURIComponent(dependencyId)}`, {
    method: "DELETE",
  });
}

export function createOperationMaterial(
  operationId: string,
  body: OperationMaterialCreate,
): Promise<OperationMaterialResponse> {
  return apiFetch<OperationMaterialResponse>(
    `/admin/operations/${encodeURIComponent(operationId)}/materials`,
    { method: "POST", body },
  );
}

export function updateOperationMaterial(
  itemId: string,
  body: OperationMaterialUpdate,
): Promise<OperationMaterialResponse> {
  return apiFetch<OperationMaterialResponse>(
    `/admin/operation-materials/${encodeURIComponent(itemId)}`,
    { method: "PATCH", body },
  );
}

export function deleteOperationMaterial(itemId: string): Promise<void> {
  return apiFetch<void>(`/admin/operation-materials/${encodeURIComponent(itemId)}`, {
    method: "DELETE",
  });
}

export function createProductComponent(
  productId: string,
  body: ComponentCreate,
): Promise<ComponentResponse> {
  return apiFetch<ComponentResponse>(
    `/admin/products/${encodeURIComponent(productId)}/components`,
    { method: "POST", body },
  );
}

export function updateProductComponent(
  componentId: string,
  body: ComponentUpdate,
): Promise<ComponentResponse> {
  return apiFetch<ComponentResponse>(
    `/admin/product-components/${encodeURIComponent(componentId)}`,
    {
      method: "PATCH",
      body,
    },
  );
}

export function deleteProductComponent(componentId: string): Promise<void> {
  return apiFetch<void>(`/admin/product-components/${encodeURIComponent(componentId)}`, {
    method: "DELETE",
  });
}

export function createComponentInput(
  operationId: string,
  body: ComponentInputCreate,
): Promise<ComponentInputResponse> {
  return apiFetch<ComponentInputResponse>(
    `/admin/operations/${encodeURIComponent(operationId)}/component-inputs`,
    { method: "POST", body },
  );
}

export function deleteComponentInput(inputId: string): Promise<void> {
  return apiFetch<void>(`/admin/component-inputs/${encodeURIComponent(inputId)}`, {
    method: "DELETE",
  });
}

/* -------------------------------------------------------------------------- */
/* Quotations, orders, jobs & audit log                                       */
/* -------------------------------------------------------------------------- */

export function listAdminQuotations(
  params: { page?: number; pageSize?: number; status?: string } = {},
  signal?: AbortSignal,
): Promise<AdminQuotationPage> {
  return apiFetch<AdminQuotationPage>("/admin/quotations", {
    query: { page: params.page, page_size: params.pageSize, status: params.status },
    signal,
  });
}

export function getAdminQuotation(
  quotationId: string,
  signal?: AbortSignal,
): Promise<AdminQuotationDetail> {
  return apiFetch<AdminQuotationDetail>(`/admin/quotations/${encodeURIComponent(quotationId)}`, {
    signal,
  });
}

export function recalculateQuotation(quotationId: string): Promise<QuotationStatus> {
  return apiFetch<QuotationStatus>(
    `/admin/quotations/${encodeURIComponent(quotationId)}/recalculate`,
    { method: "POST" },
  );
}

export function listAdminOrders(
  params: { page?: number; pageSize?: number; status?: string } = {},
  signal?: AbortSignal,
): Promise<AdminOrderPage> {
  return apiFetch<AdminOrderPage>("/admin/orders", {
    query: { page: params.page, page_size: params.pageSize, status: params.status },
    signal,
  });
}

export function updateOrderStatus(
  orderId: string,
  body: OrderStatusUpdate,
): Promise<AdminOrderResponse> {
  return apiFetch<AdminOrderResponse>(`/admin/orders/${encodeURIComponent(orderId)}/status`, {
    method: "PATCH",
    body,
  });
}

export function listAdminJobs(
  params: { page?: number; pageSize?: number; status?: string } = {},
  signal?: AbortSignal,
): Promise<JobPage> {
  return apiFetch<JobPage>("/admin/jobs", {
    query: { page: params.page, page_size: params.pageSize, status: params.status },
    signal,
  });
}

export function retryAdminJob(jobId: string): Promise<JobResponse> {
  return apiFetch<JobResponse>(`/admin/jobs/${encodeURIComponent(jobId)}/retry`, {
    method: "POST",
  });
}

export function listAuditLog(
  params: { page?: number; pageSize?: number; entityType?: string } = {},
  signal?: AbortSignal,
): Promise<AuditLogPage> {
  return apiFetch<AuditLogPage>("/admin/audit-log", {
    query: { page: params.page, page_size: params.pageSize, entity_type: params.entityType },
    signal,
  });
}
