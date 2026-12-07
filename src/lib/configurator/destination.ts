import type { Destination } from "@/lib/api/types";
/**
 * Limits of the OpenAPI `Destination` schema (docs/phase3/openapi-draft.yaml in the platform
 * repository and openapi/openapi.json): country_code ^[A-Z]{2}$, region_code optional with max 20,
 * city max 120, postal_code max 20, address_line max 200.
 * The generated types do not carry these constraints, so they are repeated here.
 */
export const DESTINATION_LIMITS = {
  region_code: 20,
  city: 120,
  postal_code: 20,
  address_line: 200,
} as const;
export type DestinationField = keyof Destination;
export type DestinationValues = Record<DestinationField, string>;
export type DestinationErrors = Partial<Record<DestinationField, string>>;
export const EMPTY_DESTINATION: DestinationValues = {
  country_code: "",
  region_code: "",
  city: "",
  postal_code: "",
  address_line: "",
};
export const DESTINATION_FIELD_ORDER: DestinationField[] = [
  "country_code",
  "region_code",
  "city",
  "postal_code",
  "address_line",
];
export function validateDestination(values: DestinationValues): DestinationErrors {
  const errors: DestinationErrors = {};
  const country = values.country_code.trim();
  if (!country) errors.country_code = "El código de país es obligatorio.";
  else if (!/^[A-Z]{2}$/.test(country)) {
    errors.country_code = "Usa dos letras mayúsculas, por ejemplo US.";
  }
  const limited = ["city", "postal_code", "address_line"] as const;
  const labels = {
    city: "La ciudad",
    postal_code: "El código postal",
    address_line: "La dirección",
  };
  for (const field of limited) {
    const value = values[field].trim();
    if (!value) errors[field] = `${labels[field]} es obligatoria.`;
    else if (value.length > DESTINATION_LIMITS[field]) {
      errors[field] =
        `${labels[field]} puede tener como máximo ${DESTINATION_LIMITS[field]} caracteres.`;
    }
  }
  if (values.region_code.trim().length > DESTINATION_LIMITS.region_code) {
    errors.region_code = `La región puede tener como máximo ${DESTINATION_LIMITS.region_code} caracteres.`;
  }
  return errors;
}
/** Trims the values and leaves out an empty optional region. */
export function toDestination(values: DestinationValues): Destination {
  const region = values.region_code.trim();
  return {
    country_code: values.country_code.trim(),
    ...(region ? { region_code: region } : {}),
    city: values.city.trim(),
    postal_code: values.postal_code.trim(),
    address_line: values.address_line.trim(),
  };
}
