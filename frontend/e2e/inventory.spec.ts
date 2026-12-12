import { test, expect } from "@playwright/test";
import { loginAsAdmin } from "./fixtures";

test.describe("zaloga in premiki", () => {
  // Nastavitev zahteva obstoj avtomata z vsaj enim predalom (A1 iz seed-a).
  test("ADMIN nastavi predal in ga vidi v Premikih", async ({ page }) => {
    await loginAsAdmin(page);
    await page.getByRole("link", { name: /^Zaloga$/i }).click();
    await expect(page.getByRole("heading", { name: /Zaloga/i })).toBeVisible();

    const machineSelect = page.getByLabel(/^Avtomat$/i).first();
    // izberemo prvi ne-prazen avtomat iz seed-a
    const firstMachine = await machineSelect
      .locator("option")
      .filter({ hasNotText: "Izberi avtomat" })
      .first()
      .getAttribute("value");
    test.skip(!firstMachine, "seed nima avtomata");
    if (firstMachine) await machineSelect.selectOption(firstMachine);

    // "Nastavi" prvega predala
    const setBtn = page.getByRole("button", { name: /^Nastavi$/ }).first();
    await setBtn.click();

    const prodSelect = page.getByLabel(/Izdelek/i);
    const firstProd = await prodSelect
      .locator("option")
      .filter({ hasNotText: "Izberi izdelek" })
      .first()
      .getAttribute("value");
    test.skip(!firstProd, "seed nima izdelka");
    if (firstProd) await prodSelect.selectOption(firstProd);

    const d = new Date();
    d.setDate(d.getDate() + 60);
    const iso = d.toISOString().slice(0, 10);

    await page.getByLabel(/^Serija$/i).fill(`E2E-${Date.now().toString(36).slice(-6)}`);
    await page.getByLabel(/Rok uporabe/i).fill(iso);
    await page.getByLabel(/Količina/i).fill("5");
    await page.getByLabel(/Prag nizke zaloge/i).fill("2");
    await page.getByRole("button", { name: /^Shrani$/ }).click();

    // Stran ohrani kontekst; v Premikih mora biti nov zapis (SET)
    await page.getByRole("link", { name: /Premiki/i }).click();
    await expect(page.getByRole("heading", { name: /Premiki zaloge/i })).toBeVisible();
    await expect(page.getByText(/Nastavitev/i).first()).toBeVisible();
  });
});
