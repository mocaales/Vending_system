import { test, expect } from "@playwright/test";
import { loginAsAdmin } from "./fixtures";

test.describe("zaloga in premiki", () => {
  test("ADMIN si ogleda zalogo izbranega avtomata", async ({ page }) => {
    await loginAsAdmin(page);
    await page.getByRole("link", { name: /^Zaloga$/i }).click();
    await expect(page.getByRole("heading", { name: /^Zaloga$/i })).toBeVisible();

    // Počakamo, da se select napolni s podatki (vsaj placeholder + 1 avtomat = 2 opciji).
    const machineSelect = page.getByLabel(/^Avtomat$/i).first();
    await expect(async () => {
      const count = await machineSelect.locator("option").count();
      expect(count).toBeGreaterThan(1);
    }).toPass({ timeout: 10_000 });

    // Izberemo prvi pravi avtomat (index 0 je placeholder "Izberi avtomat").
    await machineSelect.selectOption({ index: 1 });

    // Vsaj en predal (A1 iz seeda) mora biti v tabeli po izbiri avtomata.
    await expect(page.locator("table tbody tr").first()).toBeVisible();
  });

  test("Premiki zaloge kažejo seed oz. simulator prodaje", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/inventory/movements");
    await expect(page.getByRole("heading", { name: /Premiki zaloge/i })).toBeVisible();
    // Gumb "Prikaži" uporabi privzete filtre; po odzivu tabela vsebuje vsaj eno vrstico
    // (seed naredi SET pri polnjenju, simulator ustvari SALE).
    await page.getByRole("button", { name: /^Prikaži$/ }).click();
    await expect(page.locator("table tbody tr").first()).toBeVisible({ timeout: 10_000 });
  });
});
