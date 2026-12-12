import { defineConfig, devices } from "@playwright/test";

// E2E delajo proti pravemu stacku: `docker compose up -d` + `python backend/seed.py`.
// V CI bi se baseURL zamenjal z env E2E_BASE_URL; brez CI ohranjamo privzetek.
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:5173";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  // 1 retry zmanjša šum pri enkratnih omrežnih zamikih; več retry-jev prikrije prave regresije.
  retries: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    { name: "mobile", use: { ...devices["iPhone 13"] } },
  ],
});
