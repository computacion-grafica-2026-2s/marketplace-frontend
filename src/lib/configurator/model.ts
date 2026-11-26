import type { ProductParameter } from "@/lib/api/types";
import { checkNumeric } from "@/lib/decimal";
import { formatDecimal } from "@/lib/money";
/**
 * Form model of the configurator. It is built only from the parameter definitions returned by
 * the API. Numeric values stay decimal strings from the input to the request body.
 */
export type FormValue = string | boolean;
export type FormValues = Record<string, FormValue>;
export type Configuration = Record<string, string | boolean>;
export interface FieldError {
  parameter: string;
  code: string;
  message: string;
}
export function isNumeric(def: ProductParameter): boolean {
  return def.data_type === "NUMBER" || def.data_type === "INTEGER";
}
/** Definitions sorted by display_order (stable for equal values). */
export function sortParameters(defs: readonly ProductParameter[]): ProductParameter[] {
  return defs
    .map((def, index) => ({ def, index }))
    .sort((a, b) => (a.def.display_order ?? 0) - (b.def.display_order ?? 0) || a.index - b.index)
    .map(({ def }) => def);
}
function defaultFor(def: ProductParameter): FormValue {
  const value = def.default_value;
  if (def.data_type === "BOOLEAN") return value === true;
  if (typeof value === "string") return value;
  // Defensive: a JSON number default is shown with String(), never parsed.
  if (typeof value === "number") return String(value);
  return "";
}
/** Defaults prefilled from the API. A parameter without a default starts empty. */
export function initialValues(defs: readonly ProductParameter[]): FormValues {
  return Object.fromEntries(defs.map((def) => [def.name, defaultFor(def)]));
}
/**
 * Values kept for the current definitions. A parameter added later gets its default, a removed
 * one is dropped and values the user already entered are kept.
 */
export function reconcileValues(defs: readonly ProductParameter[], current: FormValues) {
  const defaults = initialValues(defs);
  return Object.fromEntries(
    defs.map((def) => [def.name, current[def.name] ?? defaults[def.name] ?? ""]),
  ) as FormValues;
}
/**
 * The configuration sent to the server. Numbers are trimmed strings, empty optional values
 * are left out, booleans are booleans.
 */
export function buildConfiguration(
  defs: readonly ProductParameter[],
  values: FormValues,
): Configuration {
  const config: Configuration = {};
  for (const def of defs) {
    const value = values[def.name];
    if (def.data_type === "BOOLEAN") {
      config[def.name] = value === true;
    } else if (typeof value === "string" && value.trim() !== "") {
      config[def.name] = def.data_type === "ENUM" ? value : value.trim();
    }
  }
  return config;
}
const MESSAGES: Record<string, string> = {
  REQUIRED: "This field is required.",
  WRONG_TYPE: "This value has the wrong type.",
  NOT_INTEGER: "Enter a whole number.",
  OUT_OF_RANGE: "This value is outside the allowed range.",
  NOT_IN_STEP: "This value does not match the allowed increment.",
  INVALID_OPTION: "Choose one of the listed options.",
  UNKNOWN_PARAMETER: "This parameter is not part of the product.",
};
/** Fallback text when the server sends no message. The server message is preferred. */
export function messageForCode(code: string): string {
  return MESSAGES[code] ?? "This value is not valid.";
}
function limitText(def: ProductParameter): string {
  const unit = def.unit ? ` ${def.unit}` : "";
  const { min_value: min, max_value: max } = def;
  if (min != null && max != null) {
    return `Enter a value from ${formatDecimal(min)} to ${formatDecimal(max)}${unit}.`;
  }
  if (min != null) return `Enter a value of at least ${formatDecimal(min)}${unit}.`;
  if (max != null) return `Enter a value of at most ${formatDecimal(max)}${unit}.`;
  return messageForCode("OUT_OF_RANGE");
}
function clientMessage(def: ProductParameter, code: string): string {
  const unit = def.unit ? ` ${def.unit}` : "";
  switch (code) {
    case "WRONG_TYPE":
      if (isNumeric(def)) return "Enter a number, for example 12.5.";
      if (def.data_type === "BOOLEAN") return "Choose on or off.";
      return messageForCode(code);
    case "OUT_OF_RANGE":
      return limitText(def);
    case "NOT_IN_STEP": {
      const step = def.step_value != null ? formatDecimal(def.step_value) : "";
      const from = def.min_value != null ? ` from ${formatDecimal(def.min_value)}` : "";
      return `Use steps of ${step}${unit}${from}.`;
    }
    default:
      return messageForCode(code);
  }
}
/**
 * Client-side mirror of the server rules, for fast feedback only. The server result is
 * authoritative. Returns the first problem of one parameter, or null.
 */
export function validateParameter(def: ProductParameter, value: FormValue | undefined) {
  const fail = (code: string): FieldError => ({
    parameter: def.name,
    code,
    message: clientMessage(def, code),
  });
  switch (def.data_type) {
    case "BOOLEAN":
      return typeof value === "boolean" ? null : fail("WRONG_TYPE");
    case "ENUM": {
      if (typeof value !== "string" || value === "")
        return def.is_required ? fail("REQUIRED") : null;
      const allowed = (def.options ?? []).some((option) => option.value === value);
      return allowed ? null : fail("INVALID_OPTION");
    }
    default: {
      // NUMBER and INTEGER.
      if (typeof value !== "string") return fail("WRONG_TYPE");
      const text = value.trim();
      if (text === "") return def.is_required ? fail("REQUIRED") : null;
      const problem = checkNumeric(text, {
        integer: def.data_type === "INTEGER",
        min: def.min_value,
        max: def.max_value,
        step: def.step_value,
      });
      return problem ? fail(problem) : null;
    }
  }
}
export function validateAll(defs: readonly ProductParameter[], values: FormValues): FieldError[] {
  return defs.flatMap((def) => {
    const error = validateParameter(def, values[def.name]);
    return error ? [error] : [];
  });
}
