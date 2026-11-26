import { describe, expect, it } from "vitest";
import {
  checkNumeric,
  compareDecimal,
  isDecimalString,
  isIntegerParsed,
  isStepMultiple,
  normalizeDecimal,
  parseDecimal,
} from "./decimal";
function parsed(value: string) {
  const d = parseDecimal(value);
  if (!d) throw new Error(`not decimal: ${value}`);
  return d;
}
describe("parseDecimal", () => {
  it("accepts plain, fractional and negative decimals", () => {
    expect(parseDecimal("1200")).toEqual({ units: 1200n, scale: 0 });
    expect(parseDecimal("12.50")).toEqual({ units: 1250n, scale: 2 });
    expect(parseDecimal("-0.25")).toEqual({ units: -25n, scale: 2 });
    expect(parseDecimal("007")).toEqual({ units: 7n, scale: 0 });
  });
  it.each([
    "",
    " 1",
    "1 ",
    "1e3",
    "+1",
    ".5",
    "5.",
    "1,5",
    "abc",
    "--1",
    "1.2.3",
    "NaN",
    "Infinity",
  ])("rejects %j", (value) => {
    expect(parseDecimal(value)).toBeNull();
    expect(isDecimalString(value)).toBe(false);
  });
});
describe("compareDecimal", () => {
  it("is exact where floating point is not (0.1 + 0.2 style values)", () => {
    expect(compareDecimal("0.3", "0.30")).toBe(0);
    expect(compareDecimal("0.30000000000000004", "0.3")).toBe(1);
    expect(compareDecimal("0.1", "0.2")).toBe(-1);
  });
  it("orders negatives, zero and different scales", () => {
    expect(compareDecimal("-1", "0")).toBe(-1);
    expect(compareDecimal("-0", "0")).toBe(0);
    expect(compareDecimal("-1.5", "-1.25")).toBe(-1);
    expect(compareDecimal("10", "9.999")).toBe(1);
  });
  it("handles values far beyond Number.MAX_SAFE_INTEGER", () => {
    expect(compareDecimal("9007199254740993", "9007199254740992")).toBe(1);
    expect(compareDecimal("123456789012345678901234567890", "123456789012345678901234567891")).toBe(
      -1,
    );
    expect(compareDecimal("-99999999999999999999.0001", "-99999999999999999999.0002")).toBe(1);
  });
  it("throws on a value that is not a decimal string", () => {
    expect(() => compareDecimal("1", "x")).toThrow(RangeError);
  });
});
describe("isIntegerParsed", () => {
  it("is true for whole values, including a zero fraction", () => {
    expect(isIntegerParsed(parsed("4"))).toBe(true);
    expect(isIntegerParsed(parsed("4.000"))).toBe(true);
    expect(isIntegerParsed(parsed("-4.0"))).toBe(true);
    expect(isIntegerParsed(parsed("4.5"))).toBe(false);
    expect(isIntegerParsed(parsed("0.001"))).toBe(false);
  });
});
describe("isStepMultiple", () => {
  it("counts the step from the base", () => {
    expect(isStepMultiple(parsed("1200"), parsed("800"), parsed("10"))).toBe(true);
    expect(isStepMultiple(parsed("1205"), parsed("800"), parsed("10"))).toBe(false);
    expect(isStepMultiple(parsed("12.5"), parsed("0"), parsed("12.5"))).toBe(true);
    expect(isStepMultiple(parsed("37.5"), parsed("0"), parsed("12.5"))).toBe(true);
    expect(isStepMultiple(parsed("30"), parsed("0"), parsed("12.5"))).toBe(false);
  });
  it("is exact for fractional steps that break floating point", () => {
    // 0.3 / 0.1 is 2.9999999999999996 in floating point.
    expect(isStepMultiple(parsed("0.3"), parsed("0"), parsed("0.1"))).toBe(true);
    expect(isStepMultiple(parsed("0.35"), parsed("0"), parsed("0.1"))).toBe(false);
    expect(isStepMultiple(parsed("0.3"), parsed("0.1"), parsed("0.1"))).toBe(true);
  });
  it("handles negative values and bases", () => {
    expect(isStepMultiple(parsed("-10"), parsed("-20"), parsed("5"))).toBe(true);
    expect(isStepMultiple(parsed("-12"), parsed("-20"), parsed("5"))).toBe(false);
    expect(isStepMultiple(parsed("-25"), parsed("0"), parsed("5"))).toBe(true);
  });
  it("handles very large values", () => {
    expect(
      isStepMultiple(parsed("100000000000000000000000000010"), parsed("0"), parsed("10")),
    ).toBe(true);
    expect(
      isStepMultiple(parsed("100000000000000000000000000011"), parsed("0"), parsed("10")),
    ).toBe(false);
  });
});
describe("normalizeDecimal", () => {
  it("returns the canonical form", () => {
    expect(normalizeDecimal("1200.00")).toBe("1200");
    expect(normalizeDecimal("012.50")).toBe("12.5");
    expect(normalizeDecimal("-0.0")).toBe("0");
    expect(normalizeDecimal("-3.10")).toBe("-3.1");
    expect(normalizeDecimal("0")).toBe("0");
  });
  it("returns null for invalid input", () => {
    expect(normalizeDecimal("1e3")).toBeNull();
    expect(normalizeDecimal("")).toBeNull();
  });
});
describe("checkNumeric", () => {
  const width = { min: "800", max: "2000", step: "10" };
  it("accepts valid values", () => {
    expect(checkNumeric("1200", width)).toBeNull();
    expect(checkNumeric("800", width)).toBeNull();
    expect(checkNumeric("2000", width)).toBeNull();
    expect(checkNumeric("1200.0", width)).toBeNull();
  });
  it("reports each problem", () => {
    expect(checkNumeric("abc", width)).toBe("WRONG_TYPE");
    expect(checkNumeric("1e3", width)).toBe("WRONG_TYPE");
    expect(checkNumeric("799", width)).toBe("OUT_OF_RANGE");
    expect(checkNumeric("2000.01", width)).toBe("OUT_OF_RANGE");
    expect(checkNumeric("1205", width)).toBe("NOT_IN_STEP");
    expect(checkNumeric("4.5", { ...width, integer: true })).toBe("NOT_INTEGER");
  });
  it("checks steps like 12.5 exactly", () => {
    const rules = { min: "0", max: "100", step: "12.5" };
    expect(checkNumeric("37.5", rules)).toBeNull();
    expect(checkNumeric("37.50", rules)).toBeNull();
    expect(checkNumeric("38", rules)).toBe("NOT_IN_STEP");
    expect(checkNumeric("100", rules)).toBeNull();
  });
  it("counts the step from min, not from zero", () => {
    expect(checkNumeric("105", { min: "100", step: "10" })).toBe("NOT_IN_STEP");
    expect(checkNumeric("110", { min: "100", step: "10" })).toBeNull();
  });
  it("supports negative ranges", () => {
    const rules = { min: "-10", max: "10", step: "0.5" };
    expect(checkNumeric("-10", rules)).toBeNull();
    expect(checkNumeric("-0.5", rules)).toBeNull();
    expect(checkNumeric("-10.5", rules)).toBe("OUT_OF_RANGE");
    expect(checkNumeric("-0.3", rules)).toBe("NOT_IN_STEP");
  });
  it("works with very large values and limits", () => {
    const rules = { min: "0", max: "99999999999999999999999999", step: "1" };
    expect(checkNumeric("99999999999999999999999999", rules)).toBeNull();
    expect(checkNumeric("100000000000000000000000000", rules)).toBe("OUT_OF_RANGE");
  });
  it("applies no limit when it is null or absent", () => {
    expect(checkNumeric("-1000000", { min: null, max: null, step: null })).toBeNull();
    expect(checkNumeric("5")).toBeNull();
  });
  it("is exact for 0.1 + 0.2 style inputs", () => {
    // Number("0.1") + Number("0.2") !== Number("0.3"); string decimals do not have that problem.
    expect(checkNumeric("0.3", { min: "0", max: "1", step: "0.1" })).toBeNull();
    expect(checkNumeric("0.30000000000000004", { min: "0", max: "0.3" })).toBe("OUT_OF_RANGE");
  });
});
