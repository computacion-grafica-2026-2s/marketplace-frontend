import { describe, expect, it } from "vitest";
import {
  ESTIMATE_DISCLAIMER_ES,
  PRICE_LINE_LABELS,
  estimateDisclaimerText,
  priceLineLabel,
} from "./snapshotText";

describe("priceLineLabel", () => {
  it("translates every backend code", () => {
    expect(PRICE_LINE_LABELS).toEqual({
      MATERIALS: "Materiales",
      MANUFACTURING: "Fabricación",
      ASSEMBLY: "Ensamble",
      PACKAGING: "Empaque",
      TRANSPORT: "Transporte",
      OVERHEAD: "Costos indirectos",
      MARGIN: "Margen",
      TAX: "Impuestos",
    });
    for (const [code, label] of Object.entries(PRICE_LINE_LABELS)) {
      expect(priceLineLabel({ code, label: "ignored" })).toBe(label);
    }
  });

  it("uses the English backend label when the API sends no code", () => {
    const english: [string, string][] = [
      ["Materials", "Materiales"],
      ["Manufacturing", "Fabricación"],
      ["Assembly", "Ensamble"],
      ["Packaging", "Empaque"],
      ["Transport", "Transporte"],
      ["Overhead", "Costos indirectos"],
      ["Margin", "Margen"],
      ["Tax", "Impuestos"],
    ];
    for (const [label, expected] of english) {
      expect(priceLineLabel({ label })).toBe(expected);
    }
  });

  it("prefers the code over the label", () => {
    expect(priceLineLabel({ code: "TAX", label: "Materials" })).toBe("Impuestos");
  });

  it("keeps the API label for an unknown code or label", () => {
    expect(priceLineLabel({ code: "DISCOUNT", label: "Discount" })).toBe("Discount");
    expect(priceLineLabel({ label: "Descuento especial" })).toBe("Descuento especial");
    expect(priceLineLabel({ code: "toString", label: "Custom" })).toBe("Custom");
    expect(priceLineLabel({ label: "constructor" })).toBe("constructor");
  });
});

describe("estimateDisclaimerText", () => {
  it("translates both known English notices", () => {
    expect(
      estimateDisclaimerText(
        "The delivery date is an estimate in working days. Transport time is an approximation and not a carrier commitment.",
      ),
    ).toBe(ESTIMATE_DISCLAIMER_ES);
    expect(
      estimateDisclaimerText(
        "Planning estimate in working days, not a carrier commitment. Transportation time is counted in working days as an approximation.",
      ),
    ).toBe(ESTIMATE_DISCLAIMER_ES);
  });

  it("returns any other text unchanged", () => {
    const text = "Custom disclaimer from the API (not the default one). Dates may move.";
    expect(estimateDisclaimerText(text)).toBe(text);
    expect(estimateDisclaimerText(ESTIMATE_DISCLAIMER_ES)).toBe(ESTIMATE_DISCLAIMER_ES);
  });
});
