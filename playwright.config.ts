import { defineConfig, devices } from "@playwright/test";

/**
 * Two modes:
 * - Mock (default): starts e2e/mock-api.mjs on :4010 and `next dev` on :3000 pointing at it.
 * - Real backend: set E2E_BASE_URL to a running frontend (for example the Compose stack at
 *   http://localhost:3000). No servers are started and the frontend's own
 *   NEXT_PUBLIC_API_BASE_URL decides which API it talks to.
 */
const externalBaseUrl = process.env.E2E_BASE_URL;
const baseURL = externalBaseUrl ?? "http://localhost:3000";
const mockPort = process.env.MOCK_API_PORT ?? "4010";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  // One worker: the dev server compiles pages on first use, and parallel workers time out on it.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    // Test-only page that hosts the 3D viewer (e2e/viewer3d.spec.ts), plus a cross-origin
    // asset server for the sample GLB. It is not part of the app.
    {
      command: "node e2e/viewer-harness/serve.mjs",
      url: "http://localhost:4020/",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    ...(externalBaseUrl
      ? []
      : [
          {
            command: "node e2e/mock-api.mjs",
            url: `http://localhost:${mockPort}/api/v1/health`,
            reuseExistingServer: !process.env.CI,
            env: { MOCK_API_PORT: mockPort, MOCK_ALLOWED_ORIGIN: baseURL },
          },
          {
            command: "npm run dev -- --port 3000",
            url: baseURL,
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
            env: { NEXT_PUBLIC_API_BASE_URL: `http://localhost:${mockPort}/api/v1` },
          },
        ]),
  ],
});
