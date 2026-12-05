"use client";
import type { ProductParameter } from "@/lib/api/types";
import { defaultValueText } from "@/lib/catalog/defaults";
/**
 * Read-only summary of a product's default configuration: each parameter with its default value.
 * Shown before customisation so the standard model can be requested as is.
 */
export function DefaultModelSummary({
  definitions,
}: {
  definitions: readonly ProductParameter[];
}) {
  if (definitions.length === 0) {
    return <p className="muted">Este producto no tiene opciones configurables.</p>;
  }
  return (
    <dl className="summary-list" aria-label="Valores del modelo por defecto">
      {definitions.map((def) => (
        <div className="summary-row" key={def.name}>
          <dt className="summary-term">{def.display_name}</dt>
          <dd className="summary-value">{defaultValueText(def)}</dd>
        </div>
      ))}
    </dl>
  );
}
