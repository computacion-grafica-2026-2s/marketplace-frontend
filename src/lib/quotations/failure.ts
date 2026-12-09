/**
 * The API sends a stable failure code in `failure_reason`, never prose. This is the only place
 * that turns codes into customer-facing sentences. Unknown codes get the generic sentence, and
 * the raw code is never shown.
 */
const FAILURE_MESSAGES = {
  MATERIAL_PRICE_MISSING:
    "No tenemos un precio vigente para uno de los materiales de este producto, por lo que no pudimos calcular tu cotización.",
  INVALID_FORMULA:
    "No pudimos calcular este producto con las opciones que elegiste. Prueba con otra configuración.",
  INVALID_PRODUCT_STRUCTURE:
    "Este producto no está configurado correctamente de nuestro lado, por lo que no pudimos calcular tu cotización.",
  PLANNING_DATA_INVALID:
    "No pudimos definir una programación de producción para esta configuración.",
  CURRENCY_MISMATCH:
    "No pudimos calcular tu cotización porque los precios involucrados usan monedas distintas.",
  DURATION_UNKNOWN:
    "No pudimos determinar cuánto dura una de las etapas de producción, por lo que no pudimos completar tu cotización.",
  CAD_MAPPING_INVALID: "No pudimos convertir tu configuración en un plano técnico.",
  ESTIMATE_UNAVAILABLE:
    "No pudimos generar una estimación de entrega automática para esta solicitud, por lo que requiere una revisión manual.",
  CALCULATION_FAILED:
    "No pudimos terminar de calcular tu cotización. Inténtalo de nuevo en unos minutos.",
  CAD_GENERATION_FAILED: "No pudimos generar el plano técnico de tu cotización.",
  // 3D model catalog. The backend sets MODEL_NOT_FOUND on the quotation. The CATALOG_* codes are
  // job errors of the server today, and are mapped here in case the API ever exposes them.
  MODEL_NOT_FOUND:
    "Este producto aún no tiene un modelo 3D para la configuración elegida. Pide una nueva cotización con otra configuración.",
  CATALOG_DISABLED:
    "El catálogo de modelos 3D no está disponible en este momento, por lo que no pudimos preparar tu cotización. Inténtalo de nuevo más tarde.",
  CATALOG_MISCONFIGURED:
    "El catálogo de modelos 3D no está configurado correctamente de nuestro lado, por lo que no pudimos preparar tu cotización. Contacta a soporte.",
  CATALOG_ACCESS_DENIED:
    "No pudimos acceder al catálogo de modelos 3D, por lo que no pudimos preparar tu cotización. Contacta a soporte.",
} as const satisfies Record<string, string>;
export const GENERIC_FAILURE_MESSAGE =
  "Algo salió mal al preparar tu cotización. Inténtalo de nuevo y contacta a soporte si el problema continúa.";
const GENERIC_CAD_MESSAGE =
  "No pudimos generar el plano técnico de tu cotización. Inténtalo de nuevo más tarde.";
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
