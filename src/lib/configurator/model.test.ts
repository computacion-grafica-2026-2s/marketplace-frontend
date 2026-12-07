import { describe, expect, it } from "vitest";
import { extraParameter, parameterFixture } from "@/test/catalog-mock";
import { toDestination, validateDestination, EMPTY_DESTINATION } from "./destination";
import {
  buildConfiguration,
  initialValues,
  reconcileValues,
  sortParameters,
  validateAll,
  validateParameter,
} from "./model";
function def(name: string) {
  const found = parameterFixture.find((p) => p.name === name);
  if (!found) throw new Error(name);
  return found;
}
describe("sortParameters", () => {
  it("orders by display_order without mutating the input", () => {
    const before = parameterFixture.map((p) => p.name);
    expect(sortParameters(parameterFixture).map((p) => p.name)).toEqual([
      "width",
      "load",
      "legs",
      "finish",
      "drawer",
    ]);
    expect(parameterFixture.map((p) => p.name)).toEqual(before);
  });
});
describe("initialValues and buildConfiguration", () => {
  it("prefills defaults and sends numbers as strings, booleans as booleans", () => {
    const values = initialValues(parameterFixture);
    expect(values).toEqual({
      width: "1200",
      load: "37.5",
      legs: "4",
      finish: "oak",
      drawer: false,
    });
    const config = buildConfiguration(sortParameters(parameterFixture), values);
    expect(config).toEqual({
      width: "1200",
      load: "37.5",
      legs: "4",
      finish: "oak",
      drawer: false,
    });
    expect(typeof config.width).toBe("string");
    expect(typeof config.legs).toBe("string");
  });
  it("trims numbers and leaves out empty optional values", () => {
    const values = { ...initialValues(parameterFixture), width: " 1300 ", load: "" };
    const config = buildConfiguration(parameterFixture, values);
    expect(config.width).toBe("1300");
    expect("load" in config).toBe(false);
  });
  it("starts without a default as empty", () => {
    const noDefault = { ...def("width"), default_value: null };
    expect(initialValues([noDefault])).toEqual({ width: "" });
  });
  it("keeps entered values and gives a new parameter its default", () => {
    const current = { ...initialValues(parameterFixture), width: "900" };
    const next = reconcileValues([...parameterFixture, extraParameter], current);
    expect(next.width).toBe("900");
    expect(next.paint_sheen).toBe("matte");
  });
});
describe("validateParameter (client mirror of the server rules)", () => {
  it("accepts the defaults", () => {
    expect(validateAll(parameterFixture, initialValues(parameterFixture))).toEqual([]);
  });
  it("REQUIRED for an empty required number, enum, but not for an optional one", () => {
    expect(validateParameter(def("width"), "")?.code).toBe("REQUIRED");
    expect(validateParameter(def("width"), "  ")?.code).toBe("REQUIRED");
    expect(validateParameter(def("finish"), "")?.code).toBe("REQUIRED");
    expect(validateParameter(def("load"), "")).toBeNull();
  });
  it("OUT_OF_RANGE below min and above max, with the limits in the message", () => {
    expect(validateParameter(def("width"), "790")?.code).toBe("OUT_OF_RANGE");
    expect(validateParameter(def("width"), "2010")?.code).toBe("OUT_OF_RANGE");
    expect(validateParameter(def("width"), "790")?.message).toBe(
      "Ingresa un valor de 800 a 2,000 mm.",
    );
  });
  it("NOT_IN_STEP counted from min", () => {
    expect(validateParameter(def("width"), "1205")?.code).toBe("NOT_IN_STEP");
    expect(validateParameter(def("load"), "30")?.code).toBe("NOT_IN_STEP");
    expect(validateParameter(def("load"), "25")).toBeNull();
  });
  it("NOT_INTEGER for an INTEGER with a fraction", () => {
    expect(validateParameter(def("legs"), "4.5")?.code).toBe("NOT_INTEGER");
    expect(validateParameter(def("legs"), "4.0")).toBeNull();
  });
  it("WRONG_TYPE for text and exponent notation, and for a non-boolean switch value", () => {
    expect(validateParameter(def("width"), "abc")?.code).toBe("WRONG_TYPE");
    expect(validateParameter(def("width"), "1e3")?.code).toBe("WRONG_TYPE");
    expect(validateParameter(def("drawer"), "yes")?.code).toBe("WRONG_TYPE");
    expect(validateParameter(def("drawer"), true)).toBeNull();
  });
  it("INVALID_OPTION for an enum value that is not an option", () => {
    expect(validateParameter(def("finish"), "pine")?.code).toBe("INVALID_OPTION");
    expect(validateParameter(def("finish"), "walnut")).toBeNull();
  });
});
describe("destination", () => {
  const valid = {
    country_code: "US",
    region_code: "",
    city: "Austin",
    postal_code: "73301",
    address_line: "1 Main St",
  };
  it("requires the mandatory fields", () => {
    expect(Object.keys(validateDestination(EMPTY_DESTINATION)).sort()).toEqual([
      "address_line",
      "city",
      "country_code",
      "postal_code",
    ]);
    expect(validateDestination(valid)).toEqual({});
  });
  it("applies the OpenAPI lengths and the country pattern", () => {
    expect(validateDestination({ ...valid, country_code: "us" }).country_code).toBeDefined();
    expect(validateDestination({ ...valid, country_code: "USA" }).country_code).toBeDefined();
    expect(validateDestination({ ...valid, city: "c".repeat(120) }).city).toBeUndefined();
    expect(validateDestination({ ...valid, city: "c".repeat(121) }).city).toBeDefined();
    expect(
      validateDestination({ ...valid, postal_code: "1".repeat(21) }).postal_code,
    ).toBeDefined();
    expect(
      validateDestination({ ...valid, address_line: "a".repeat(201) }).address_line,
    ).toBeDefined();
    expect(
      validateDestination({ ...valid, address_line: "a".repeat(200) }).address_line,
    ).toBeUndefined();
  });
  it("trims values and omits an empty region", () => {
    expect(toDestination({ ...valid, city: " Austin " })).toEqual({
      country_code: "US",
      city: "Austin",
      postal_code: "73301",
      address_line: "1 Main St",
    });
    expect(toDestination({ ...valid, region_code: "TX" }).region_code).toBe("TX");
  });
});
