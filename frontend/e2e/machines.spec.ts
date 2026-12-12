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

    // Počakamo na POST odziv, da ne tekmujemo z renderom dialoga po cold-start-u.
    const [createResponse] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes("/api/v1/machines") && r.request().method() === "POST",
        { timeout: 15_000 },
      ),
      page.getByRole("button", { name: /^Ustvari$/i }).click(),
    ]);
    expect(createResponse.status()).toBeLessThan(400);

    // Dialog prikaže ključ enkrat; gumb iščemo zamejeno znotraj njega.
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/Ključ/i);
    await dialog.getByRole("button", { name: /Ključ sem shranil/i }).click();

    // Dialog se zapre; nato se seznam osveži in prikaže nov avtomat.
    await expect(dialog).toBeHidden();
    await expect(page.getByText(name)).toBeVisible({ timeout: 10_000 });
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
