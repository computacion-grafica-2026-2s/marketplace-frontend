/**
 * The API sends a stable failure code in `failure_reason`, never prose. This is the only place
 * that turns codes into customer-facing sentences. Unknown codes get the generic sentence, and
 * the raw code is never shown.
 */
const FAILURE_MESSAGES = {
  MATERIAL_PRICE_MISSING:
    "We do not have a current price for one of the materials in this product, so we could not calculate your quotation.",
  INVALID_FORMULA:
    "We could not calculate this product with the options you chose. Try a different configuration.",
  INVALID_PRODUCT_STRUCTURE:
    "This product is not set up correctly on our side, so we could not calculate your quotation.",
  PLANNING_DATA_INVALID: "We could not work out a production schedule for this configuration.",
  CURRENCY_MISMATCH:
    "We could not calculate your quotation because the prices involved use different currencies.",
  DURATION_UNKNOWN:
    "We could not work out how long one of the production steps takes, so we could not complete your quotation.",
  CAD_MAPPING_INVALID: "We could not turn your configuration into a technical drawing.",
  ESTIMATE_UNAVAILABLE:
    "We could not produce an automatic delivery estimate for this request, so it needs a manual review.",
  CALCULATION_FAILED:
    "We could not finish calculating your quotation. Please try again in a few minutes.",
  CAD_GENERATION_FAILED: "We could not generate the technical drawing for your quotation.",
} as const satisfies Record<string, string>;
export const GENERIC_FAILURE_MESSAGE =
  "Something went wrong while preparing your quotation. Please try again, and contact support if it keeps happening.";
const GENERIC_CAD_MESSAGE =
  "We could not generate the technical drawing for your quotation. Please try again later.";
function isKnownCode(code: string): code is keyof typeof FAILURE_MESSAGES {
  return Object.hasOwn(FAILURE_MESSAGES, code);
}
/** Friendly sentence for a failure code. Accepts null and undefined (no code sent). */
export function friendlyFailureMessage(code: string | null | undefined): string {
  if (!code) return GENERIC_FAILURE_MESSAGE;
  if (isKnownCode(code)) return FAILURE_MESSAGES[code];
  // CAD_<category> codes from the drawing step share one sentence.
  if (code.startsWith("CAD_")) return GENERIC_CAD_MESSAGE;
  return GENERIC_FAILURE_MESSAGE;
}
