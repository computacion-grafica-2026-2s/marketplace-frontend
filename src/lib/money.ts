/**
 * The single place where decimal strings from the API are formatted for display.
 * Values are handled as strings only. They are never parsed into floating point numbers,
 * never rounded, and never used for arithmetic.
 */
const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?$/;

export interface FormatDecimalOptions {
  locale?: string;
  /** Pads with zeros up to this many fraction digits. Never truncates or rounds. */
  minFractionDigits?: number;
}

function separators(locale: string | undefined): { group: string; decimal: string } {
  // Formatting a constant only to learn the locale's separators.
  const parts = new Intl.NumberFormat(locale).formatToParts(11111.1);
  return {
    group: parts.find((p) => p.type === "group")?.value ?? "",
    decimal: parts.find((p) => p.type === "decimal")?.value ?? ".",
  };
}

export function formatDecimal(value: string, options: FormatDecimalOptions = {}): string {
  const match = DECIMAL.exec(value.trim());
  if (!match) throw new RangeError(`Not a decimal string: "${value}"`);
  const [, sign = "", rawInt = "0", rawFraction = ""] = match;
  const integer = rawInt.replace(/^0+(?=\d)/, "");
  const fraction = rawFraction.padEnd(options.minFractionDigits ?? 0, "0");
  const { group, decimal } = separators(options.locale);
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  const isZero = /^0*$/.test(integer) && /^0*$/.test(fraction);
  return `${isZero ? "" : sign}${grouped}${fraction ? decimal + fraction : ""}`;
}

/** Formats a decimal-string amount with its ISO currency code, e.g. "1,234.50 USD". */
export function formatMoney(
  amount: string,
  currency: string,
  options: FormatDecimalOptions = {},
): string {
  return `${formatDecimal(amount, { minFractionDigits: 2, ...options })} ${currency}`;
}
