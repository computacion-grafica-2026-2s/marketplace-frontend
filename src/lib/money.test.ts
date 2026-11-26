import { describe, expect, it } from "vitest";
import { formatDecimal, formatMoney } from "./money";

describe("formatDecimal", () => {
  it("keeps float-artifact-looking strings exactly as given", () => {
    // 0.1 + 0.2 in floating point is 0.30000000000000004. The formatter must not compute.
    expect(formatDecimal("0.30000000000000004", { locale: "en-US" })).toBe("0.30000000000000004");
    expect(formatDecimal("0.3", { locale: "en-US" })).toBe("0.3");
    expect(formatDecimal("0.1", { locale: "en-US" })).toBe("0.1");
    expect(formatDecimal("1.005", { locale: "en-US" })).toBe("1.005");
  });

  it("never loses precision on values beyond double range", () => {
    expect(formatDecimal("12345678901234567890.123456789", { locale: "en-US" })).toBe(
      "12,345,678,901,234,567,890.123456789",
    );
    expect(formatDecimal("9007199254740993", { locale: "en-US" })).toBe("9,007,199,254,740,993");
  });

  it("does not round or truncate, and only pads when asked", () => {
    expect(formatDecimal("2.999", { locale: "en-US", minFractionDigits: 2 })).toBe("2.999");
    expect(formatDecimal("2.5", { locale: "en-US", minFractionDigits: 2 })).toBe("2.50");
    expect(formatDecimal("7", { locale: "en-US", minFractionDigits: 2 })).toBe("7.00");
  });

  it("handles signs, leading zeros and zero", () => {
    expect(formatDecimal("-1234.5", { locale: "en-US" })).toBe("-1,234.5");
    expect(formatDecimal("007.10", { locale: "en-US" })).toBe("7.10");
    expect(formatDecimal("-0.00", { locale: "en-US" })).toBe("0.00");
    expect(formatDecimal("0", { locale: "en-US" })).toBe("0");
  });

  it("uses the locale separators", () => {
    expect(formatDecimal("1234567.89", { locale: "de-DE" })).toBe("1.234.567,89");
  });

  it.each(["", "abc", "1e3", "1,5", "1.", ".5", "NaN", "Infinity", "1 2", "--1"])(
    "rejects non-decimal input %j",
    (input) => {
      expect(() => formatDecimal(input)).toThrow(RangeError);
    },
  );
});

describe("formatMoney", () => {
  it("formats amount and currency code with two fraction digits minimum", () => {
    expect(formatMoney("1234.5", "USD", { locale: "en-US" })).toBe("1,234.50 USD");
    expect(formatMoney("0.30000000000000004", "USD", { locale: "en-US" })).toBe(
      "0.30000000000000004 USD",
    );
  });
});
