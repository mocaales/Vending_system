import { test, expect } from "@playwright/test";
import { loginAsAdmin, unique } from "./fixtures";

test.describe("izdelki", () => {
  test("ADMIN ustvari izdelek", async ({ page }) => {
    await loginAsAdmin(page);
    await page.getByRole("link", { name: /^Izdelki$/i }).click();
    await expect(page.getByRole("heading", { name: /Izdelki/i })).toBeVisible();

    const name = `E2E ${unique("Izdelek")}`;
    await page.getByRole("button", { name: /\+ Dodaj izdelek/i }).click();
    await page.getByLabel(/^Naziv$/i).fill(name);
    // Izberemo prvo kategorijo, ki je na voljo (iz seed-a)
    const catSelect = page.getByLabel(/Kategorija/i);
    const firstOption = await catSelect
      .locator("option")
      .filter({ hasNotText: "Izberi kategorijo" })
      .first()
      .getAttribute("value");
    if (firstOption) await catSelect.selectOption(firstOption);
    await page.getByLabel(/Cena \(EUR\)/i).fill("1.50");
    await page.getByLabel(/Teža \(g\)/i).fill("250");
    await page.getByLabel(/URL slike/i).fill("https://placehold.co/400x300");
    await page.getByRole("button", { name: /^Ustvari$/i }).click();

    // Novi izdelek je na seznamu
    await expect(page.getByText(name)).toBeVisible({ timeout: 10_000 });
  });
});
