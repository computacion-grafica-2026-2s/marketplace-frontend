/**
 * Decimal helpers for validation of API decimal strings ("1200", "12.5", "-0.25").
 * Values are parsed into an integer coefficient and a scale (BigInt), so comparisons and
 * multiple-of checks are exact. Nothing here goes through Number, parseFloat or floating point.
 * Accepted syntax: optional "-", digits, optional "." followed by digits. No exponent, no "+",
 * no surrounding spaces (trim before calling).
 */
const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?$/;
export interface Decimal {
  /** Coefficient: the value multiplied by 10^scale. */
  units: bigint;
  scale: number;
}
export function parseDecimal(value: string): Decimal | null {
  const match = DECIMAL.exec(value);
  if (!match) return null;
  const [, sign = "", integer = "0", fraction = ""] = match;
  const units = BigInt(`${integer}${fraction}`);
  return { units: sign === "-" ? -units : units, scale: fraction.length };
}
export function isDecimalString(value: string): boolean {
  return DECIMAL.test(value);
}
function rescale(d: Decimal, scale: number): bigint {
  return d.units * 10n ** BigInt(scale - d.scale);
}
function align(a: Decimal, b: Decimal): [bigint, bigint] {
  const scale = Math.max(a.scale, b.scale);
  return [rescale(a, scale), rescale(b, scale)];
}
export function compareParsed(a: Decimal, b: Decimal): -1 | 0 | 1 {
  const [x, y] = align(a, b);
  return x < y ? -1 : x > y ? 1 : 0;
}
/** Compares two decimal strings. Throws RangeError when either is not a decimal string. */
export function compareDecimal(a: string, b: string): -1 | 0 | 1 {
  const x = parseDecimal(a);
  const y = parseDecimal(b);
  if (!x || !y) throw new RangeError(`Not a decimal string: "${x ? b : a}"`);
  return compareParsed(x, y);
}
export function isIntegerParsed(d: Decimal): boolean {
  return d.units % 10n ** BigInt(d.scale) === 0n;
}
/** True when `value - base` is an exact multiple of `step` (step must be greater than zero). */
export function isStepMultiple(value: Decimal, base: Decimal, step: Decimal): boolean {
  if (step.units <= 0n) return true;
  const scale = Math.max(value.scale, base.scale, step.scale);
  const diff = rescale(value, scale) - rescale(base, scale);
  return diff % rescale(step, scale) === 0n;
}
/**
 * Canonical form: no leading zeros, no trailing fraction zeros, no "-0".
 * Matches the backend's canonical decimal strings. Returns null for invalid input.
 */
export function normalizeDecimal(value: string): string | null {
  const match = DECIMAL.exec(value);
  if (!match) return null;
  const [, sign = "", rawInteger = "0", rawFraction = ""] = match;
  const integer = rawInteger.replace(/^0+(?=\d)/, "");
  const fraction = rawFraction.replace(/0+$/, "");
  const isZero = integer === "0" && fraction === "";
  return `${isZero ? "" : sign}${integer}${fraction ? `.${fraction}` : ""}`;
}
export type NumericProblem = "WRONG_TYPE" | "NOT_INTEGER" | "OUT_OF_RANGE" | "NOT_IN_STEP";
export interface NumericRules {
  integer?: boolean;
  min?: string | null;
  max?: string | null;
  step?: string | null;
}
/**
 * Mirrors the backend numeric rules on decimal strings:
 * type, then integer, then range, then step counted from `min` (or from 0 without a min).
 * Returns the first problem or null. Limits that are not decimal strings are ignored.
 */
export function checkNumeric(value: string, rules: NumericRules = {}): NumericProblem | null {
  const parsed = parseDecimal(value);
  if (!parsed) return "WRONG_TYPE";
  if (rules.integer && !isIntegerParsed(parsed)) return "NOT_INTEGER";
  const min = rules.min != null ? parseDecimal(rules.min) : null;
  const max = rules.max != null ? parseDecimal(rules.max) : null;
  const step = rules.step != null ? parseDecimal(rules.step) : null;
  if (min && compareParsed(parsed, min) < 0) return "OUT_OF_RANGE";
  if (max && compareParsed(parsed, max) > 0) return "OUT_OF_RANGE";
  if (step) {
    const base = min ?? { units: 0n, scale: 0 };
    if (!isStepMultiple(parsed, base, step)) return "NOT_IN_STEP";
  }
  return null;
}
