import { test, expect } from '@playwright/test';

test.describe('BusGo Cloud End-to-End Critical Flows', () => {
  test('Public home page -> search trips -> view seats -> login -> checkout -> mock payment -> ticket display', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Your Journey Starts Here\./i })).toBeVisible();

    await page.locator('#search-origin').fill('Addis Ababa');
    await page.locator('#search-destination').fill('Adama');
    await page.getByRole('button', { name: /Search Buses/i }).click();

    await expect(page).toHaveURL(/\/search/);
    await expect(page.getByText(/Addis Ababa.*Adama/i).first()).toBeVisible();

    await page.getByRole('link', { name: /Select Seats/i }).first().click();
    await expect(page).toHaveURL(/\/trips\//);

    // Authenticate first using seeded passenger account
    await page.getByRole('button', { name: /Sign in to Reserve Seats/i }).click();
    await expect(page).toHaveURL(/\/auth\/login/);

    await page.locator('#login-email').fill('passenger@cloudbus.local');
    await page.locator('#login-password').fill('LocalPass123!');
    await page.locator('form button[type="submit"]').click();

    await expect(page).toHaveURL(/\/trips\//);
    const availableSeatBtn = page.locator('button[aria-label*="- AVAILABLE"]').first();
    const seatLabel = await availableSeatBtn.getAttribute('aria-label');
    const observer = await page.context().browser().newPage();
    const listening = observer.waitForRequest(req => req.url().endsWith('/changes') && req.url().includes('/trips/'));
    await observer.goto(page.url());
    await listening;
    await expect(observer.getByRole('button', { name: seatLabel, exact: true })).toBeVisible();
    const changed = observer.waitForResponse(async response =>
      response.url().includes('/trips/') && response.url().endsWith('/changes') &&
      response.status() === 200 && (await response.json()).data.updated);
    await availableSeatBtn.click();
    await page.getByRole('button', { name: /Continue to Checkout/i }).click();

    await expect(page).toHaveURL(/\/checkout/);
    await page.locator('form input[type="checkbox"]').check();
    await page.getByRole('button', { name: /Confirm Hold & Proceed to Payment/i }).click();

    await expect(page).toHaveURL(/\/payment\/status/);
    await changed;
    await expect(observer.getByRole('button', { name: seatLabel.replace('AVAILABLE', 'RESERVED'), exact: true })).toBeVisible();
    await observer.close();
    await page.getByRole('button', { name: /Simulate Success Webhook/i }).click();
    await expect(page.getByText(/Issued Digital Tickets/i)).toBeVisible({ timeout: 15000 });
  });

  test('Pass plans & Admin console render live API data', async ({ page }) => {
    await page.goto('/passes');
    await expect(page.getByRole('heading', { name: /Digital Bus Pass Plans/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Daily Unlimited Commuter Pass/i })).toBeVisible();

    await page.goto('/auth/login');
    await page.locator('#login-email').fill('admin@cloudbus.local');
    await page.locator('#login-password').fill('LocalPass123!');
    await page.locator('form button[type="submit"]').click();

    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByRole('heading', { name: /Administrator Console/i })).toBeVisible();
    await expect(page.getByText(/Ticket Validation Statistics/i)).toBeVisible();
  });
});
