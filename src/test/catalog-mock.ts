import { http, HttpResponse } from "msw";
import type { ConfigurationValidation, Product, ProductParameter } from "@/lib/api/types";
import { API, errorBody } from "./api-mock";
/** Parameter definitions of every data type. Numbers and limits are decimal strings. */
export const parameterFixture: ProductParameter[] = [
  // Deliberately not in display order, the configurator must sort it.
  {
    name: "finish",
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
    display_order: 40,
  },
  {
    name: "width",
    display_name: "Width",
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
    name: "load",
    display_name: "Load",
    data_type: "NUMBER",
    default_value: "37.5",
    min_value: "0",
    max_value: "100",
    step_value: "12.5",
    unit: "kg",
    options: null,
    is_required: false,
    display_order: 20,
  },
  {
    name: "legs",
    display_name: "Number of legs",
    data_type: "INTEGER",
    default_value: "4",
    min_value: "2",
    max_value: "8",
    step_value: "2",
    unit: null,
    options: null,
    is_required: true,
    display_order: 30,
  },
  {
    name: "drawer",
    display_name: "Drawer",
    data_type: "BOOLEAN",
    default_value: false,
    min_value: null,
    max_value: null,
    step_value: null,
    unit: null,
    options: null,
    is_required: false,
    display_order: 50,
  },
];
/** A parameter the frontend has never seen. Adding it to a fixture must be enough. */
export const extraParameter: ProductParameter = {
  name: "paint_sheen",
  display_name: "Paint sheen",
  data_type: "ENUM",
  default_value: "matte",
  min_value: null,
  max_value: null,
  step_value: null,
  unit: null,
  options: [
    { value: "matte", label: "Matte" },
    { value: "gloss", label: "Gloss" },
  ],
  is_required: true,
  display_order: 60,
};
export const productFixture: Product = {
  id: "22222222-2222-4222-8222-222222222222",
  code: "STUDY_TABLE",
  name: "Study table",
  description: "A table you configure.",
  category: "Furniture",
  image_reference: null,
};
export const productsFixture: Product[] = [
  productFixture,
  { ...productFixture, id: "33333333-3333-4333-8333-333333333333", name: "Music box", code: "MB" },
];
export const VALID: ConfigurationValidation = {
  valid: true,
  normalized_configuration: {
    width: "1200",
    load: "37.5",
    legs: "4",
    finish: "oak",
    drawer: false,
  },
  errors: [],
};
export function invalid(...errors: { parameter: string; code: string; message: string }[]) {
  return { valid: false, normalized_configuration: null, errors };
}
export interface CatalogMock {
  /** Bodies received by POST validate-configuration, in order. */
  validateBodies: unknown[];
  /** Bodies received by POST /quotations. */
  quotationBodies: unknown[];
}
export function catalogHandlers(options: {
  product?: Product;
  products?: Product[];
  parameters?: ProductParameter[];
  /** Maps the received configuration to the validation result. Default: always valid. */
  validate?: (configuration: Record<string, unknown>) => ConfigurationValidation;
  quotationId?: string;
}) {
  const mock: CatalogMock = { validateBodies: [], quotationBodies: [] };
  const product = options.product ?? productFixture;
  const handlers = [
    http.get(`${API}/products`, () => HttpResponse.json(options.products ?? productsFixture)),
    http.get(`${API}/products/:id`, () => HttpResponse.json(product)),
    http.get(`${API}/products/:id/parameters`, () =>
      HttpResponse.json(options.parameters ?? parameterFixture),
    ),
    http.post(`${API}/products/:id/validate-configuration`, async ({ request }) => {
      const body = (await request.json()) as { configuration: Record<string, unknown> };
      mock.validateBodies.push(body);
      return HttpResponse.json(options.validate ? options.validate(body.configuration) : VALID);
    }),
    http.post(`${API}/quotations`, async ({ request }) => {
      mock.quotationBodies.push(await request.json());
      return HttpResponse.json(
        { id: options.quotationId ?? "44444444-4444-4444-8444-444444444444", status: "PENDING" },
        { status: 202 },
      );
    }),
  ];
  return { mock, handlers };
}
export const notFoundResponse = () =>
  HttpResponse.json(errorBody("NOT_FOUND", "Product not found."), { status: 404 });
