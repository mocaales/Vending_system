import { test, expect } from "@playwright/test";

/**
 * Stran `/stanje` je javna in neodvisna od prehoda. Vsaka sekcija je v enem od
 * petih stanj (po pogodbi §13 in #230):
 *   - »Monitor ni nastavljen« (prazen URL)
 *   - »Nalagam…« / »Monitor se prebuja…«
 *   - podatki (povzetek »X od Y deluje« + tabela)
 *   - »Monitor ni dosegljiv« z gumbom »Poskusi znova«
 *
 * Testi tu preverjajo samo javno dostopnost in prisotnost treh sekcij; podrobni prikaz
 * UP/DOWN je pokrit s unit testi (`src/pages/StatusPage.test.tsx`).
 */
test.describe("javna stran »Stanje storitev«", () => {
  test("se odpre brez prijave in pokaže tri sekcije", async ({ page }) => {
    await page.goto("/stanje");
    await expect(page.getByRole("heading", { name: /Stanje storitev/i })).toBeVisible();
    await expect(page.getByRole("region", { name: /Monitor Aleš/i })).toBeVisible();
    await expect(page.getByRole("region", { name: /Monitor Nejc/i })).toBeVisible();
    await expect(page.getByRole("region", { name: /Monitor Darko/i })).toBeVisible();
  });

  test("vsaka sekcija je v enem od pričakovanih stanj", async ({ page }) => {
    await page.goto("/stanje");
    const regions = await page.getByRole("region", { name: /^Monitor / }).all();
    expect(regions.length).toBeGreaterThanOrEqual(3);
    for (const region of regions) {
      // Katerokoli izmed veljavnih stanj (ne silimo okolja).
      await expect(region).toContainText(
        /ni nastavljen|Nalagam|prebuja|ni dosegljiv|od [0-9]+ .*storitev/i,
      );
    }
  });

  test("povezava na prijavo je v sidebarju", async ({ page }) => {
    await page.goto("/stanje");
    // Sidebar (gost): ima gumb "Prijava" (login) ali če je operater že prijavljen,
    // je dostopna njegova navigacija. Preverimo, da obstaja vsaj ena povezava Prijava.
    const loginLink = page.getByRole("link", { name: /^Prijava$/i });
    const dashboardLink = page.getByRole("link", { name: /^Nadzorna plošča$/i });
    const anyEntryVisible =
      (await loginLink.isVisible().catch(() => false)) ||
      (await dashboardLink.isVisible().catch(() => false));
    expect(anyEntryVisible).toBe(true);
  });
});
