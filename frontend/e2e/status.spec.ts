import { test, expect } from "@playwright/test";

/**
 * Stran `/stanje` je javna in neodvisna od prehoda. V privzetem .env so URL-ji monitorjev
 * prazni, zato CI pričakuje tri sekcije z »Monitor ni nastavljen«. Prikaz UP/DOWN je
 * pokrit s unit testi (`src/pages/StatusPage.test.tsx`).
 */
test.describe("javna stran »Stanje storitev«", () => {
  test("se odpre brez prijave in pokaže tri sekcije", async ({ page }) => {
    await page.goto("/stanje");
    await expect(page.getByRole("heading", { name: /Stanje storitev/i })).toBeVisible();
    await expect(page.getByRole("region", { name: /Monitor Aleš/i })).toBeVisible();
    await expect(page.getByRole("region", { name: /Monitor Nejc/i })).toBeVisible();
    await expect(page.getByRole("region", { name: /Monitor Darko/i })).toBeVisible();
  });

  test("brez nastavljenih URL-jev vsaka sekcija pokaže »Monitor ni nastavljen«", async ({
    page,
  }) => {
    await page.goto("/stanje");
    const regions = await page.getByRole("region", { name: /^Monitor / }).all();
    expect(regions.length).toBeGreaterThanOrEqual(3);
    for (const region of regions) {
      await expect(region).toContainText(/ni nastavljen/i);
    }
  });

  test("povezava na prijavo je prisotna", async ({ page }) => {
    await page.goto("/stanje");
    const loginLink = page.getByRole("link", { name: /^Prijava$/i });
    await expect(loginLink).toBeVisible();
  });
});
