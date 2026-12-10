import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

const BASE_URL = process.env.APP_URL ?? "http://localhost:3000";
const SERVER_START_TIMEOUT_MS = 10 * 60_000;

/**
 * E2E tests run against the local dev stack (docker compose db + Martin), so map tiles match the
 * data the app writes. Tests only create entities named "E2E …" and remove them afterwards.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  // One shared database: run serially.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  timeout: 120_000,
  reporter: "list",
  globalTeardown: "./e2e/support/global-teardown.ts",
  use: {
    baseURL: BASE_URL,
    locale: "he-IL",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // MapLibre needs WebGL; headless Chromium provides it through SwiftShader.
        launchOptions: { args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] },
      },
    },
  ],
  webServer: {
    // Next.js recommends testing the production build.
    command: "pnpm build && pnpm start",
    url: `${BASE_URL}/entities`,
    reuseExistingServer: true,
    timeout: SERVER_START_TIMEOUT_MS,
  },
});
