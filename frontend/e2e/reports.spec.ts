import { test, expect } from "@playwright/test";
import { loginAsAdmin } from "./fixtures";

test.describe("poročila", () => {
  test("ADMIN izbere predlog obdobja in prenese CSV", async ({ page }) => {
    await loginAsAdmin(page);
    await page.getByRole("link", { name: /Poročila/i }).click();
    await expect(page.getByRole("heading", { name: /Poročila/i })).toBeVisible();

    await page.getByRole("button", { name: /Zadnjih 7 dni/i }).click();

    // Prenos CSV: čakamo na 'download' dogodek
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 15_000 }),
      page.getByRole("button", { name: /Prenesi CSV/i }).click(),
    ]);
    const filename = download.suggestedFilename();
    expect(filename).toMatch(/\.csv$/i);
  });
});
