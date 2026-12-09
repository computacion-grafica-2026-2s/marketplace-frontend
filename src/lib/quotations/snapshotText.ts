/**
 * Spanish text for strings that the API stores in the quotation snapshot in English.
 * Display only: no amounts or business rules live here.
 */

/** Spanish labels by price line code (backend `quotations/pricing.py`, same table as the email). */
export const PRICE_LINE_LABELS: Readonly<Record<string, string>> = {
  MATERIALS: "Materiales",
  MANUFACTURING: "Fabricación",
  ASSEMBLY: "Ensamble",
  PACKAGING: "Empaque",
  TRANSPORT: "Transporte",
  OVERHEAD: "Costos indirectos",
  MARGIN: "Margen",
  TAX: "Impuestos",
};

/**
 * The API (`PriceLineResponse`) currently returns only `label` and `amount`, not the line `code`.
 * The label is the English text the backend assigns to each code (`LABELS` in `pricing.py`), so it
 * identifies the code until the API exposes it. When it does, `code` takes precedence.
 */
const CODE_BY_ENGLISH_LABEL: Readonly<Record<string, string>> = {
  Materials: "MATERIALS",
  Manufacturing: "MANUFACTURING",
  Assembly: "ASSEMBLY",
  Packaging: "PACKAGING",
  Transport: "TRANSPORT",
  Overhead: "OVERHEAD",
  Margin: "MARGIN",
  Tax: "TAX",
};

function lookup(table: Readonly<Record<string, string>>, key: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
}

/** Spanish label of a price line. An unknown code or label keeps the label from the API. */
export function priceLineLabel(line: { code?: string | null; label: string }): string {
  const code = line.code ?? lookup(CODE_BY_ENGLISH_LABEL, line.label);
  return (code ? lookup(PRICE_LINE_LABELS, code) : undefined) ?? line.label;
}

/** The Spanish text of the estimate notice (same wording as the email, `notifications/rendering.py`). */
export const ESTIMATE_DISCLAIMER_ES =
  "La fecha de entrega es una estimación en días hábiles. El tiempo de transporte es aproximado y no es un compromiso de la transportadora.";

/** English notices that older and current snapshots contain. */
const KNOWN_ENGLISH_DISCLAIMERS: ReadonlySet<string> = new Set([
  "The delivery date is an estimate in working days. Transport time is an approximation and not a carrier commitment.",
  "Planning estimate in working days, not a carrier commitment. Transportation time is counted in working days as an approximation.",
]);

/** Spanish estimate notice when the text is a known English one, otherwise the text unchanged. */
export function estimateDisclaimerText(text: string): string {
  return KNOWN_ENGLISH_DISCLAIMERS.has(text.trim()) ? ESTIMATE_DISCLAIMER_ES : text;
}
