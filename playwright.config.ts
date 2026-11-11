import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

const PORT = 3100;
/** While this file exists, the fake market data provider fails (see e2e/degraded.spec.ts). */
export const FAIL_FILE = path.join(tmpdir(), "markets-monitor-e2e-provider-fail");
// Use a system-provided Chromium when there is one; otherwise Playwright's own download.
const SYSTEM_CHROMIUM = "/opt/pw-browsers/chromium";

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-cache.ts",
  globalTeardown: "./e2e/global-cache.ts",
  // The tests share one database and one quote cache.
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1440, height: 900 },
    // The interface follows the browser language; the tests read the Portuguese texts.
    locale: "pt-PT",
    launchOptions: existsSync(SYSTEM_CHROMIUM) ? { executablePath: SYSTEM_CHROMIUM } : {},
  },
  webServer: {
    // A dev server: the fake provider is refused when NODE_ENV is "production".
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { MARKET_PROVIDER: "fake", MARKET_PROVIDER_FAIL_FILE: FAIL_FILE },
  },
});
