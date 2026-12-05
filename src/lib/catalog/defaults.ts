import type { ProductParameter } from "@/lib/api/types";
import { isDecimalString } from "@/lib/decimal";
import { formatDecimal } from "@/lib/money";
/**
 * Human text of a parameter's default value, for read-only display (the default-model summary and
 * the category list "measures"). Decimal values are formatted as strings, never converted to a JS
 * number. ENUM shows the option label; BOOLEAN shows Sí/No.
 */
export function defaultValueText(def: ProductParameter): string {
  const value = def.default_value;
  if (def.data_type === "BOOLEAN") return value === true ? "Sí" : "No";
  if (def.data_type === "ENUM") {
    if (typeof value !== "string" || value === "") return "Sin definir";
    const match = (def.options ?? []).find((option) => option.value === value);
    return match?.label ?? value;
  }
  // NUMBER / INTEGER. Keep the string form; format only true decimal strings.
  const unit = def.unit ? ` ${def.unit}` : "";
  if (typeof value === "string" && value !== "") {
    return `${isDecimalString(value) ? formatDecimal(value) : value}${unit}`;
  }
  if (typeof value === "number") return `${String(value)}${unit}`;
  return "Sin definir";
}
/**
 * Short one-line summary of the numeric "measures" (NUMBER/INTEGER parameters) with their default
 * value, for the category product list. ENUM and BOOLEAN parameters are left out to keep it short.
 */
export function measuresLine(definitions: readonly ProductParameter[]): string {
  return definitions
    .filter((def) => def.data_type === "NUMBER" || def.data_type === "INTEGER")
    .map((def) => `${def.display_name}: ${defaultValueText(def)}`)
    .join(" · ");
}
