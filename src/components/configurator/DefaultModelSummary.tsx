"use client";
import type { ProductParameter } from "@/lib/api/types";
import { isDecimalString } from "@/lib/decimal";
import { formatDecimal } from "@/lib/money";
/**
 * Read-only summary of a product's default configuration: each parameter with its default value.
 * Shown before customisation so the standard model can be requested as is. Decimal values are
 * formatted as strings (never converted to a JS number).
 */
function defaultText(def: ProductParameter): string {
  const value = def.default_value;
  if (def.data_type === "BOOLEAN") return value === true ? "Yes" : "No";
  if (def.data_type === "ENUM") {
    if (typeof value !== "string" || value === "") return "Not set";
    const match = (def.options ?? []).find((option) => option.value === value);
    return match?.label ?? value;
  }
  // NUMBER / INTEGER. Keep the string form; format only true decimal strings.
  const unit = def.unit ? ` ${def.unit}` : "";
  if (typeof value === "string" && value !== "") {
    return `${isDecimalString(value) ? formatDecimal(value) : value}${unit}`;
  }
  if (typeof value === "number") return `${String(value)}${unit}`;
  return "Not set";
}
export function DefaultModelSummary({
  definitions,
}: {
  definitions: readonly ProductParameter[];
}) {
  if (definitions.length === 0) {
    return <p className="muted">This product has no configurable options.</p>;
  }
  return (
    <dl className="summary-list" aria-label="Default model values">
      {definitions.map((def) => (
        <div className="summary-row" key={def.name}>
          <dt className="summary-term">{def.display_name}</dt>
          <dd className="summary-value">{defaultText(def)}</dd>
        </div>
      ))}
    </dl>
  );
}
