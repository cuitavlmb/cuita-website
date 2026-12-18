import { defineConfig } from "@playwright/test";
import path from "node:path";

const PORT = Number(process.env.TEST_PORT || 3100);
const OUT = process.env.TEST_REPORT_DIR || path.resolve(process.cwd(), "tests", ".tmp", "pw");

// Browser tests. The server (temp database copy) is started by scripts/test-all.mjs; to run this alone,
// start it first with `npm run test:serve`. Uses the Chrome already installed on the PC (no download).
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: /.*\.spec\.ts/,
  timeout: 150_000,          // generous: the app is slow on a busy PC (a full run takes 20-40 minutes)
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,                    // one shared database
  retries: 1,                    // a slow machine can time out a page load once; a real bug fails twice
  outputDir: path.join(OUT, "artifacts"),
  reporter: [
    ["list"],
    ["json", { outputFile: path.join(OUT, "playwright.json") }],
  ],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    acceptDownloads: true,
    actionTimeout: 15_000,        // a click that cannot happen fails after 15 s instead of waiting for the whole test timeout
    navigationTimeout: 120_000,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1366, height: 768 } }, grepInvert: /@mobile/ },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, grep: /@mobile/ },
  ],
});
