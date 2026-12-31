import { test, expect } from '@playwright/test';

test('BusGo Cloud smoke test: home page loads with branding, search, and navigation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Your Journey Starts Here\./i })).toBeVisible();
  await expect(page.getByRole('combobox', { name: /From \(Departure\)/i })).toBeVisible();
  await expect(page.getByRole('combobox', { name: /To \(Destination\)/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Search Buses/i })).toBeVisible();
});
