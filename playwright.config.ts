import { defineConfig } from "@playwright/test";
import { E2E_API_PORT, E2E_URL, e2eEnv } from "./e2e/env";

// The journeys share one database, so they run in order, one at a time. Edge is already on
// Windows: no browser download.
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL: E2E_URL,
    channel: "msedge",
    locale: "fr-FR",
    trace: "retain-on-failure",
    // Without a sound card the media clock stands still; a silent sink lets the music play on.
    launchOptions: { args: ["--disable-audio-output"] },
  },
  webServer: [
    {
      command: "bun e2e/serve-api.ts",
      url: `http://localhost:${E2E_API_PORT}/api/health`,
      env: e2eEnv,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "bun run --cwd apps/web build && bun apps/web/dist/serve.js",
      url: E2E_URL,
      // A production build: NODE_ENV=test would bundle React's development build.
      env: { ...e2eEnv, NODE_ENV: "production" },
      reuseExistingServer: false,
      timeout: 300_000,
    },
  ],
});
