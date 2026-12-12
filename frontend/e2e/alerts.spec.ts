import { test, expect } from "@playwright/test";
import { loginAsAdmin } from "./fixtures";

test.describe("alarmi", () => {
  // Scenarij je mehak: če ni odprtih alarmov (brez simulatorja), test skoči.
  // Praktično: `docker compose up simulator` pogosto ustvari alarme (OFFLINE, LOW_STOCK).
  test("ADMIN potrdi ročni alarm, če obstaja", async ({ page }) => {
    await loginAsAdmin(page);
    // Na dashboardu se prikaže Aktivni alarmi
    const ackBtn = page.getByRole("button", { name: /^Potrdi$/i }).first();
    const found = await ackBtn.isVisible({ timeout: 3_000 }).catch(() => false);
    test.skip(!found, "ni aktivnih nepotrjenih alarmov v trenutnem stanju");
    if (found) {
      await ackBtn.click();
      // Po potrditvi se gumb odstrani ali se alarm premakne v potrjene.
      await expect(ackBtn).toBeHidden({ timeout: 10_000 });
    }
  });
});
