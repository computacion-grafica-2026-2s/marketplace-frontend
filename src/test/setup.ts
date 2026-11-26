import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";
import { setSessionExpiredHandler } from "@/lib/api/client";
import { clearAccessToken } from "@/lib/api/token-store";
import { server } from "./api-mock";

process.env.NEXT_PUBLIC_API_BASE_URL = "http://api.test/api/v1";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  clearAccessToken();
  setSessionExpiredHandler(null);
});
afterAll(() => server.close());
