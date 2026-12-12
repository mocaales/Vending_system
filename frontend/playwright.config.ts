import { defineConfig, devices } from "@playwright/test";
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Tiho naloži `.env` iz korena repozitorija, da operater ne rabi vsakič ročno
// izvoziti E2E_ADMIN_PASSWORD. Playwright sicer process.env bere iz lupine.
const configDir = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(configDir, "..", ".env");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const match = /^([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line.trim());
    if (match && process.env[match[1]] === undefined) {
      // BOOTSTRAP_OPERATOR_PASSWORD iz .env prepišemo v E2E_ADMIN_PASSWORD, če ta ni nastavljen.
      process.env[match[1]] = match[2];
    }
  }
  if (!process.env.E2E_ADMIN_PASSWORD && process.env.BOOTSTRAP_OPERATOR_PASSWORD) {
    process.env.E2E_ADMIN_PASSWORD = process.env.BOOTSTRAP_OPERATOR_PASSWORD;
  }
  if (!process.env.E2E_ADMIN_EMAIL && process.env.BOOTSTRAP_OPERATOR_EMAIL) {
    process.env.E2E_ADMIN_EMAIL = process.env.BOOTSTRAP_OPERATOR_EMAIL;
  }
}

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
    {
      // iPhone 13 velikost + Chrome, ne WebKit, da `npm run e2e:install`
      // (ki prinese samo Chromium) pokrije oba profila.
      name: "mobile",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 3,
      },
    },
  ],
});
