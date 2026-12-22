import { defineConfig, devices } from "@playwright/test";

// Runs the end-to-end suite against the deployed site (synthetic letters only):
//   npx playwright test -c playwright.live.config.ts
// LIVE_URL overrides the address. No local server is started.
// Left out: the photo evaluation, and the test that deliberately sends a fake case number in a
// URL to prove the privacy check catches leaks (that test belongs on the local server only).
const LIVE_URL = process.env.LIVE_URL ?? "https://noticeguard-letters.vercel.app";

export default defineConfig({
  testDir: "./e2e",
  testIgnore: ["photo-eval.spec.ts"],
  grepInvert: /privacy check itself catches a leak/,
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  timeout: 60_000,
  use: {
    baseURL: LIVE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
});
