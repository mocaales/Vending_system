import { test, expect } from "@playwright/test";
import { loginAsAdmin, unique } from "./fixtures";

test.describe("avtomati", () => {
  test("ADMIN ustvari avtomat, pridobi ključ, vidi ga na seznamu", async ({ page }) => {
    await loginAsAdmin(page);
    await page
      .getByRole("link", { name: /Avtomati/i })
      .first()
      .click();
    await expect(page.getByRole("heading", { name: /Avtomati/i })).toBeVisible();

    const code = unique("E2E").toUpperCase();
    const name = `E2E Avtomat ${code}`;

    await page.getByRole("button", { name: /\+ Dodaj avtomat/i }).click();
    await page.getByLabel(/Oznaka \(npr\./i).fill(code);
    await page.getByLabel(/Ime avtomata/i).fill(name);
    await page.getByLabel(/Naslov/i).fill("E2E Naslov 1");
    await page.getByLabel(/Zemljepisna širina/i).fill("46.55");
    await page.getByLabel(/Zemljepisna dolžina/i).fill("15.64");
    // en predal je že privzeto dodan (A1)
    await page.getByRole("button", { name: /^Ustvari$/i }).click();

    // Dialog prikaže ključ enkrat
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/Ključ/i);
    await page.getByRole("button", { name: /Ključ sem shranil/i }).click();

    // Nazaj na seznam: novi avtomat je viden
    await expect(page.getByText(name)).toBeVisible();
  });

  test("ADMIN odpre pregled avtomata in dostopa do ključev", async ({ page }) => {
    await loginAsAdmin(page);
    await page
      .getByRole("link", { name: /Avtomati/i })
      .first()
      .click();
    const anyMachineLink = page.locator("table tbody a").first();
    await anyMachineLink.click();
    await expect(page.getByRole("heading", { name: /Pregled avtomata/i })).toBeVisible();
    await page
      .getByRole("link", { name: /Ključi/i })
      .first()
      .click();
    await expect(page.getByRole("heading", { name: /Ključi avtomata/i })).toBeVisible();
  });
});
