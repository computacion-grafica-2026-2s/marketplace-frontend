import { afterEach, describe, expect, it, vi } from "vitest";
import { getApiBaseUrl } from "./config";

afterEach(() => vi.unstubAllEnvs());

describe("getApiBaseUrl", () => {
  it("defaults to the relative same-origin /api/v1", () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "");
    expect(getApiBaseUrl()).toBe("/api/v1");
  });

  it("keeps an explicit value without the trailing slash", () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "https://api.example.test/api/v1/");
    expect(getApiBaseUrl()).toBe("https://api.example.test/api/v1");
  });
});
