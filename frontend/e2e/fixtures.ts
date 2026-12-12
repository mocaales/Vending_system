import { Page, expect } from "@playwright/test";

// Privzeti bootstrap operater (glej .env: BOOTSTRAP_OPERATOR_EMAIL).
// Geslo je v BOOTSTRAP_OPERATOR_PASSWORD; za lokalni razvoj pogosto `admin-pass-1234`.
export const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "operater@vending.local";
export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "admin-pass-1234";

/** Opravi prijavo kot ADMIN in počaka na nadzorno ploščo. */
export const loginAsAdmin = async (page: Page): Promise<void> => {
  await page.goto("/login");
  await page.getByLabel(/E-?naslov/i).fill(ADMIN_EMAIL);
  await page.getByLabel(/Geslo/i).fill(ADMIN_PASSWORD);
  await Promise.all([
    page.waitForURL((url) => !url.pathname.startsWith("/login")),
    // Gumb ima tekst "Prijava" oz. "Prijavljam..." med klicem – /Prijav/i pokrije oboje.
    page.getByRole("button", { name: /Prijav/i }).click(),
  ]);
  // Dashboard ima naslov "Nadzorna plošča".
  await expect(page.getByRole("heading", { name: /Nadzorna plošča/i })).toBeVisible();
};

/** Pomagalnik za unikatne vrednosti med teki (brez čiščenja seed-a). */
export const unique = (prefix: string) => `${prefix}-${Date.now().toString(36).slice(-6)}`;
