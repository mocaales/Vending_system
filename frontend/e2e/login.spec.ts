import { test, expect } from "@playwright/test";
import { ADMIN_EMAIL, ADMIN_PASSWORD, loginAsAdmin } from "./fixtures";

test.describe("prijava / odjava", () => {
  test("ADMIN se prijavi in odjavi", async ({ page }) => {
    await loginAsAdmin(page);
    await page.getByRole("button", { name: /Odjava/i }).click();
    await page.waitForURL((url) => url.pathname.includes("/login"));
    await expect(page.getByLabel(/E-?naslov/i)).toBeVisible();
  });

  test("Napačno geslo pokaže sporočilo o neuspeli prijavi", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel(/E-?naslov/i).fill(ADMIN_EMAIL);
    await page.getByLabel(/Geslo/i).fill("WRONG-password-12345");
    await page.getByRole("button", { name: /Prijavi/i }).click();
    await expect(page.getByRole("alert")).toContainText(/geslo|Preveč|prijav/i);
    // Ostanemo na /login.
    await expect(page).toHaveURL(/\/login/);
  });

  test("Potekla seja preusmeri na prijavo", async ({ page }) => {
    // Simulacija: prijava, nato nastavimo potekel žeton v sessionStorage in osvežimo.
    await loginAsAdmin(page);
    await page.evaluate(() => {
      sessionStorage.setItem("expiresAt", "2000-01-01T00:00:00Z");
    });
    // Katerakoli GET zahteva (ki jo sproži osvežitev strani) sproži TOKEN_EXPIRED pot.
    await page.reload();
    await page.waitForURL(/\/login/);
    await expect(page).toHaveURL(/\/login/);
    // Prijava ponovno deluje — ni treba ročnega čiščenja.
    await expect(page.getByLabel(/E-?naslov/i)).toBeVisible();
  });

  test("Napačen format e-pošte sprozi HTML5 validacijo", async ({ page }) => {
    // Robustno: samo da obrazec ne pošlje; osnovna validacija brskalnika.
    await page.goto("/login");
    await page.getByLabel(/E-?naslov/i).fill("ni-mail");
    await page.getByLabel(/Geslo/i).fill("neki-neki-12");
    await page.getByRole("button", { name: /Prijavi/i }).click();
    // Pri HTML5 validaciji URL ostane /login.
    await expect(page).toHaveURL(/\/login/);
  });

  // ADMIN_PASSWORD iz env naj bo postavljen (BOOTSTRAP_OPERATOR_PASSWORD ali E2E_ADMIN_PASSWORD).
  // Če ni, prijava pade z napačnim geslom; v tem primeru dobimo informativno trditev.
  test("E2E_ADMIN_PASSWORD ni prazen", () => {
    expect(ADMIN_PASSWORD.length).toBeGreaterThanOrEqual(1);
  });
});
