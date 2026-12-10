import { beforeEach, describe, expect, it } from "vitest";
import {
  clearPendingConfiguration,
  peekPendingConfiguration,
  savePendingConfiguration,
} from "./pending-configuration";

beforeEach(() => window.sessionStorage.clear());

describe("pending configuration", () => {
  it("returns the saved values for the same product only, until cleared", () => {
    savePendingConfiguration("p1", { width: "1200", drawer: true });
    expect(peekPendingConfiguration("p2")).toBeNull();
    expect(peekPendingConfiguration("p1")).toEqual({ width: "1200", drawer: true });
    clearPendingConfiguration();
    expect(peekPendingConfiguration("p1")).toBeNull();
  });

  it("drops values older than 30 minutes", () => {
    savePendingConfiguration("p1", { width: "1200" });
    expect(peekPendingConfiguration("p1", Date.now() + 31 * 60 * 1000)).toBeNull();
  });

  it.each([
    "not json",
    JSON.stringify({ productId: "p1", savedAt: Date.now(), values: { a: 1 } }),
    JSON.stringify({ productId: "p1", savedAt: Date.now(), values: { a: { b: "x" } } }),
    JSON.stringify({ productId: "p1", savedAt: Date.now(), values: {} }),
  ])("ignores invalid content %#", (raw) => {
    window.sessionStorage.setItem("nexora:pending-configuration", raw);
    expect(peekPendingConfiguration("p1")).toBeNull();
  });
});
