import { expect, test } from '@playwright/test';

test.describe('PropertySphere E2E Smoke Suite', () => {
  test('navigates public landing -> property search -> listing detail', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.getByRole('link', { name: 'Properties' }).first().click();
    await expect(page).toHaveURL(/\/properties/);
    await expect(page.getByRole('heading', { name: 'Search Properties' })).toBeVisible();

    const firstCard = page.locator('a[href^="/properties/"]').first();
    if (await firstCard.count()) {
      await firstCard.click();
      await expect(page).toHaveURL(/\/properties\/.+/);
    }
  });

  test('shows inline validation error on /login for invalid email', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('invalid-email');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByRole('alert')).toContainText('Please enter a valid email address');
  });

  test('redirects unauthenticated users from /owner and /tenant to /login', async ({ page }) => {
    await page.goto('/owner');
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/tenant');
    await expect(page).toHaveURL(/\/login/);
  });
});
