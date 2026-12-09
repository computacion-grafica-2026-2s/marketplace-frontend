import { defineConfig, devices, type PlaywrightTestConfig } from "@playwright/test";

type WebServers = Extract<PlaywrightTestConfig["webServer"], unknown[]>;

/**
 * Three modes:
 * - Mock (default, `npm run test:e2e`): starts e2e/mock-api.mjs on :4010 and `next dev` on :3000
 *   whose /api/v1 proxy targets it. Runs every spec except the 3D viewer one.
 * - Real backend: set E2E_BASE_URL to a running frontend (for example the Compose stack at
 *   http://localhost:3000). No servers are started and the frontend's own
 *   BACKEND_INTERNAL_URL (server side proxy target) decides which API it talks to.
 * - 3D viewer (`npm run test:e2e:viewer`, E2E_VIEWER=1): runs only e2e/viewer3d.spec.ts against a
 *   test-only harness (Vite on :4020, sample GLB on :4021). Neither the harness nor the viewer
 *   spec is started in the other two modes, so a busy port 4020/4021 cannot break them.
 */
const viewerMode = process.env.E2E_VIEWER === "1";
const externalBaseUrl = process.env.E2E_BASE_URL;
// E2E_APP_PORT moves the mock-mode dev server when port 3000 is taken (default 3000).
const appPort = process.env.E2E_APP_PORT ?? "3000";
const baseURL = externalBaseUrl ?? `http://localhost:${appPort}`;
const mockPort = process.env.MOCK_API_PORT ?? "4010";

const appServers: WebServers = externalBaseUrl
  ? []
  : [
      {
        command: "node e2e/mock-api.mjs",
        url: `http://localhost:${mockPort}/api/v1/health`,
        reuseExistingServer: !process.env.CI,
        env: { MOCK_API_PORT: mockPort, MOCK_ALLOWED_ORIGIN: baseURL },
      },
      {
        command: `npm run dev -- --port ${appPort}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        // The browser uses the relative default (/api/v1, same origin) and the Next.js server
        // proxies it to the mock. The secret is a fixed fake value so a spec can check it is
        // sent to the backend and never reaches the browser.
        env: {
          NEXT_PUBLIC_API_BASE_URL: "/api/v1",
          BACKEND_INTERNAL_URL: `http://localhost:${mockPort}`,
          PROXY_SHARED_SECRET: "e2e-proxy-secret-not-real",
        },
      },
    ];

const viewerHarness: WebServers = [
  {
    command: "node e2e/viewer-harness/serve.mjs",
    url: "http://localhost:4020/",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  // One worker: the dev server compiles pages on first use, and parallel workers time out on it.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: viewerMode
    ? [
        {
          name: "viewer3d",
          testMatch: "viewer3d.spec.ts",
          use: { ...devices["Desktop Chrome"] },
        },
      ]
    : [
        {
          name: "chromium",
          testMatch: "**/*.spec.ts",
          testIgnore: "viewer3d.spec.ts",
          use: { ...devices["Desktop Chrome"] },
        },
      ],
  webServer: viewerMode ? viewerHarness : appServers,
});
