import type { components } from "./schema";

/** Types come from the generated OpenAPI schema. Do not hand-write contract types. */
export type User = components["schemas"]["UserResponse"];
export type TokenResponse = components["schemas"]["TokenResponse"];
export type RegisterRequest = components["schemas"]["RegisterRequest"];
export type LoginRequest = components["schemas"]["LoginRequest"];

export type Product = components["schemas"]["ProductResponse"];
export type ProductParameter = components["schemas"]["ProductParameterResponse"];
export type EnumOption = components["schemas"]["EnumOption"];
export type ConfigurationRequest = components["schemas"]["ConfigurationRequest"];
export type ConfigurationValidation = components["schemas"]["ConfigurationValidationResponse"];
export type ProductModel = components["schemas"]["ProductModelResponse"];
export type ModelPart = components["schemas"]["ModelPartResponse"];
export type Destination = components["schemas"]["DestinationInput"];
export type QuotationCreate = components["schemas"]["QuotationCreate"];
export type QuotationStatus = components["schemas"]["QuotationStatusResponse"];
export type QuotationStatusValue = QuotationStatus["status"];
export type StageDurations = components["schemas"]["StageDurations"];
export type Money = components["schemas"]["Money"];
export type PriceLine = components["schemas"]["PriceLineResponse"];
export type Quotation = components["schemas"]["QuotationResponse"];
export type QuotationPage = components["schemas"]["QuotationPage"];
export type Order = components["schemas"]["OrderResponse"];
export type OrderStatusValue = Order["status"];
export type OrderPage = components["schemas"]["OrderPage"];
export type ConfirmationPreview = components["schemas"]["ConfirmationPreview"];

/* -------------------------------------------------------------------------- */
/* Admin (B9 / F5)                                                            */
/* -------------------------------------------------------------------------- */

export type AdminProductResponse = components["schemas"]["AdminProductResponse"];
export type AdminProductPage = components["schemas"]["Page_AdminProductResponse_"];
export type AdminProductDetail = components["schemas"]["AdminProductDetail"];
export type ProductCreate = components["schemas"]["ProductCreate"];
export type ProductUpdate = components["schemas"]["ProductUpdate"];
export type AdminParameterResponse = components["schemas"]["AdminParameterResponse"];
export type ParameterCreate = components["schemas"]["ParameterCreate"];
export type ParameterUpdate = components["schemas"]["ParameterUpdate"];
export type EnumOptionInput = components["schemas"]["EnumOptionInput"];

export type MaterialAdminResponse = components["schemas"]["MaterialAdminResponse"];
export type MaterialAdminPage = components["schemas"]["Page_MaterialAdminResponse_"];
export type MaterialCreate = components["schemas"]["MaterialCreate"];
export type MaterialUpdate = components["schemas"]["MaterialUpdate"];
export type PriceResponse = components["schemas"]["PriceResponse"];
export type PricePage = components["schemas"]["Page_PriceResponse_"];
export type PriceCreate = components["schemas"]["PriceCreate"];

export type InventoryAdjust = components["schemas"]["InventoryAdjust"];
export type InventoryResponse = components["schemas"]["InventoryResponse"];
export type StockReconciliationReport = components["schemas"]["StockReconciliationReport"];

export type TransportRateResponse = components["schemas"]["TransportRateResponse"];
export type TransportRatePut = components["schemas"]["TransportRatePut"];

export type PricingParameterList = components["schemas"]["PricingParameterList"];
export type PricingParameterResponse = components["schemas"]["PricingParameterResponse"];
export type PricingParameterCreate = components["schemas"]["PricingParameterCreate"];
export type PricingParameterHistory = components["schemas"]["PricingParameterHistory"];

export type ProductionStructure = components["schemas"]["ProductionStructure"];
export type OperationResponse = components["schemas"]["OperationResponse"];
export type OperationCreate = components["schemas"]["OperationCreate"];
export type OperationUpdate = components["schemas"]["OperationUpdate"];
export type DependencyResponse = components["schemas"]["DependencyResponse"];
export type DependencyCreate = components["schemas"]["DependencyCreate"];
export type OperationMaterialResponse = components["schemas"]["OperationMaterialResponse"];
export type OperationMaterialCreate = components["schemas"]["OperationMaterialCreate"];
export type OperationMaterialUpdate = components["schemas"]["OperationMaterialUpdate"];
export type ComponentResponse = components["schemas"]["ComponentResponse"];
export type ComponentCreate = components["schemas"]["ComponentCreate"];
export type ComponentUpdate = components["schemas"]["ComponentUpdate"];
export type ComponentInputResponse = components["schemas"]["ComponentInputResponse"];
export type ComponentInputCreate = components["schemas"]["ComponentInputCreate"];

export type AdminQuotationItem = components["schemas"]["AdminQuotationItem"];
export type AdminQuotationPage = components["schemas"]["Page_AdminQuotationItem_"];
export type AdminQuotationDetail = components["schemas"]["AdminQuotationDetail"];

export type AdminOrderResponse = components["schemas"]["AdminOrderResponse"];
export type AdminOrderPage = components["schemas"]["AdminOrderPage"];
export type OrderStatusUpdate = components["schemas"]["OrderStatusUpdate"];

export type JobResponse = components["schemas"]["JobResponse"];
export type JobPage = components["schemas"]["Page_JobResponse_"];
export type AuditLogEntry = components["schemas"]["AuditLogEntry"];
export type AuditLogPage = components["schemas"]["Page_AuditLogEntry_"];
