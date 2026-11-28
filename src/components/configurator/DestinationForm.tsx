"use client";
import { Input } from "@/components/ui/Input";
import {
  DESTINATION_LIMITS,
  type DestinationErrors,
  type DestinationField,
  type DestinationValues,
} from "@/lib/configurator/destination";
export interface DestinationFormProps {
  values: DestinationValues;
  /** Errors to show. The parent decides when a field's error becomes visible. */
  errors: DestinationErrors;
  idPrefix: string;
  onChange: (field: DestinationField, value: string) => void;
  onBlur: (field: DestinationField) => void;
}
export function DestinationForm({
  values,
  errors,
  idPrefix,
  onChange,
  onBlur,
}: DestinationFormProps) {
  const common = (field: DestinationField) => ({
    id: `${idPrefix}-${field}`,
    value: values[field],
    error: errors[field],
    onChange: (event: { target: { value: string } }) => onChange(field, event.target.value),
    onBlur: () => onBlur(field),
  });
  return (
    <fieldset className="fieldset">
      <legend className="fieldset-legend">Destination</legend>
      <div className="form-grid">
        <Input
          label="Country code"
          hint="Two letters, for example US."
          autoComplete="country"
          maxLength={2}
          required
          {...common("country_code")}
          onChange={(event) => onChange("country_code", event.target.value.toUpperCase())}
        />
        <Input
          label="Region (optional)"
          hint="Region or state code, for example TX."
          autoComplete="address-level1"
          maxLength={DESTINATION_LIMITS.region_code}
          {...common("region_code")}
        />
        <Input
          label="City"
          autoComplete="address-level2"
          maxLength={DESTINATION_LIMITS.city}
          required
          {...common("city")}
        />
        <Input
          label="Postal code"
          autoComplete="postal-code"
          maxLength={DESTINATION_LIMITS.postal_code}
          required
          {...common("postal_code")}
        />
        <div className="form-grid-wide">
          <Input
            label="Address line"
            autoComplete="address-line1"
            maxLength={DESTINATION_LIMITS.address_line}
            required
            {...common("address_line")}
          />
        </div>
      </div>
    </fieldset>
  );
}
