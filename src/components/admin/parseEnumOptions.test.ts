import { describe, expect, it } from "vitest";
import { parseEnumOptions } from "./ProductDetailAdmin";

describe("parseEnumOptions", () => {
  it("parses value=Label pairs and defaults the label to the value", () => {
    expect(parseEnumOptions(" oak=Oak wood , pine,, walnut = Walnut ")).toEqual([
      { value: "oak", label: "Oak wood" },
      { value: "pine", label: "pine" },
      { value: "walnut", label: "Walnut" },
    ]);
  });
  it("returns an empty list for empty input", () => {
    expect(parseEnumOptions("  ")).toEqual([]);
  });
});
