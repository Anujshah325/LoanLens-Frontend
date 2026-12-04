import fs from "node:fs";

import { defineConfig, devices } from "@playwright/test";

const DEFAULT_E2E_PORT = 3100;
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${DEFAULT_E2E_PORT}`;

const windowsChromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const useInstalledChromeChannel =
  process.env.PLAYWRIGHT_USE_BUNDLED_CHROMIUM !== "1" &&
  process.platform === "win32" &&
  fs.existsSync(windowsChromePath);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  webServer: process.env.E2E_SKIP_WEBSERVER
    ? undefined
    : [
        {
          command: "node e2e/mock-api-server.mjs",
          port: 8011,
          reuseExistingServer: !process.env.CI,
        },
        {
          command: `npm run start -- -p ${DEFAULT_E2E_PORT} -H 127.0.0.1`,
          port: DEFAULT_E2E_PORT,
          reuseExistingServer: false,
          timeout: 120_000,
          env: {
            FASTAPI_INTERNAL_URL: "http://127.0.0.1:8011",
            SESSION_SECRET: "loanlens-e2e-session-secret-min-32-chars",
            NEXT_PUBLIC_LOCAL_UPLOAD: "false",
          },
        },
      ],
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(useInstalledChromeChannel ? { channel: "chrome" } : {}),
      },
    },
  ],
});
