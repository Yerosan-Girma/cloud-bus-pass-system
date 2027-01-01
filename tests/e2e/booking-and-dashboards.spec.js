import { test, expect } from '@playwright/test';

test.describe('BusGo Cloud End-to-End Critical Flows', () => {
  test('Public home page -> search trips -> view seats -> register/login -> checkout -> mock payment -> ticket display', async ({ page, request }) => {
    const uniqueSuffix = `${Date.now()}${Math.floor(Math.random() * 100)}`;
    const paxEmail = `e2e.bk.${uniqueSuffix}@example.com`;
    const paxPass = 'PaxE2ePass#1';
    const reg = await request.post('/api/v1/auth/register', {
      data: { email: paxEmail, fullName: 'E2E Booking Passenger', phone: `+25191${uniqueSuffix.slice(-7)}`, password: paxPass }
    });
    expect(reg.status()).toBe(201);

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Your Journey Starts Here\./i })).toBeVisible();

    await page.locator('#search-origin').fill('Addis Ababa');
    await page.locator('#search-destination').fill('Adama');
    await page.getByRole('button', { name: /Search Buses/i }).click();

    await expect(page).toHaveURL(/\/search/);
    await expect(page.getByText(/Addis Ababa.*Adama/i).first()).toBeVisible();

    await page.getByRole('link', { name: /Select Seats/i }).first().click();
    await expect(page).toHaveURL(/\/trips\//);

    // Authenticate using registered passenger account
    await page.getByRole('button', { name: /Sign in to Reserve Seats/i }).click();
    await expect(page).toHaveURL(/\/auth\/login/);

    await page.locator('#login-email').fill(paxEmail);
    await page.locator('#login-password').fill(paxPass);
    await page.locator('form button[type="submit"]').click();

    await expect(page).toHaveURL(/\/trips\//);
    const availableSeatBtn = page.locator('button[aria-label*="- AVAILABLE"]').nth(2);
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

    const ticketLink = page.getByRole('link', { name: /View Ticket/i }).first();
    await ticketLink.click();
    await expect(page).toHaveURL(/\/passenger\/tickets\//);
    const ticketId = page.url().split('/passenger/tickets/')[1];
    const token = await page.evaluate(() => localStorage.getItem('cbp_access_token'));
    expect(token).toBeTruthy();
    const pdfRes = await request.get(`/api/v1/tickets/${ticketId}/pdf`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    expect(pdfRes.status()).toBe(200);
    expect(pdfRes.headers()['content-type']).toContain('application/pdf');
    // Also exercise the real Download PDF button in UI
    await expect(page.getByRole('button', { name: /Download PDF/i })).toBeEnabled();
    await page.getByRole('button', { name: /Download PDF/i }).click();
  });

  test('Pass plans & Admin console render live API data', async ({ page }) => {
    await page.goto('/passes');
    await expect(page.getByRole('heading', { name: /Digital Bus Pass Plans/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Daily Unlimited Commuter Pass/i })).toBeVisible();

    await page.goto('/auth/login');
    await page.locator('#login-email').fill(process.env.ADMIN_EMAIL || '');
    await page.locator('#login-password').fill(process.env.ADMIN_PASSWORD || '');
    await page.locator('form button[type="submit"]').click();

    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByRole('heading', { name: /Administrator Console/i })).toBeVisible();
    await expect(page.getByText(/Ticket Validation Statistics/i)).toBeVisible();
  });

  test('Bus pass checkout -> simulated payment failure -> retry -> webhook verification -> pass issued & renewal', async ({ page, request }) => {
    const paxEmail = `e2e.pass.${Date.now()}@example.com`;
    const paxPass = 'PaxPassE2e#1';
    const reg = await request.post('/api/v1/auth/register', {
      data: { email: paxEmail, fullName: 'E2E Pass Passenger', password: paxPass }
    });
    expect(reg.status()).toBe(201);

    await page.goto('/passes');
    await expect(page.getByRole('heading', { name: /Digital Bus Pass Plans/i })).toBeVisible();

    await page.getByRole('button', { name: /^Purchase Pass$/i }).first().click();
    await expect(page).toHaveURL(/\/auth\/login\?next=.*passes%2Fcheckout/);

    await page.locator('#login-email').fill(paxEmail);
    await page.locator('#login-password').fill(paxPass);
    await page.locator('form button[type="submit"]').click();

    await expect(page).toHaveURL(/\/passes\/checkout\?planId=/);
    await expect(page.getByRole('heading', { name: /Confirm Commuter Pass Order/i })).toBeVisible();

    await page.getByText('CBE Birr', { exact: true }).click();
    await page.getByRole('button', { name: /Confirm Pass & Proceed to Payment/i }).click();

    await expect(page).toHaveURL(/\/payment\/status\?passId=.*&paymentId=.*&method=cbe_birr/);
    await expect(page.getByText(/Complete Pass Payment/i)).toBeVisible();

    // Verify failed payment -> retry flow works just like trip booking
    await page.getByRole('button', { name: /Simulate Failed Payment/i }).click();
    await expect(page.getByText('Payment Failed', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Retry Payment/i }).click();

    await expect(page.getByText('Payment Failed', { exact: true })).not.toBeVisible();
    await page.getByRole('button', { name: /Simulate Success Webhook/i }).click();

    await expect(page.getByText(/Issued Digital Bus Pass/i)).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: /Go to My Bus Passes/i }).click();
    await expect(page).toHaveURL(/\/passenger\/passes/);
    await expect(page.getByRole('button', { name: /^Renew$/i }).first()).toBeVisible();

    // Test renewal payment flow via PassCheckoutPage -> PaymentStatusPage
    await page.getByRole('button', { name: /^Renew$/i }).first().click();
    await expect(page).toHaveURL(/\/passes\/checkout\?renewPassId=/);
    await page.getByRole('button', { name: /Confirm Renewal & Proceed to Payment/i }).click();
    await expect(page).toHaveURL(/\/payment\/status\?passId=.*&paymentId=/);
    await page.getByRole('button', { name: /Simulate Success Webhook/i }).click();
    await expect(page.getByText(/Your Bus Pass Has Been Renewed!/i)).toBeVisible({ timeout: 15000 });
  });

  test('Admin adds inspector by email -> inspector logs in -> changes password & profile -> logs in with new password', async ({ page }) => {
    await page.goto('/auth/login');
    await expect(page.getByText(/Local Test Accounts/i)).toHaveCount(0);
    await page.locator('#login-email').fill(process.env.ADMIN_EMAIL || '');
    await page.locator('#login-password').fill(process.env.ADMIN_PASSWORD || '');
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/admin/);

    await page.goto('/admin/users');
    await expect(page.getByRole('button', { name: /Add User by Email/i })).toBeVisible();
    await page.getByRole('button', { name: /Add User by Email/i }).click();

    const uniqueEmail = `e2e.insp.${Date.now()}@example.com`;
    const initialInspPass = 'InitInspPass#2027';
    await page.locator('#add-u-name').fill('E2E Gate Inspector');
    await page.locator('#add-u-email').fill(uniqueEmail);
    await page.locator('#add-u-role').selectOption('INSPECTOR');
    await page.locator('#add-u-pw').fill(initialInspPass);
    const opOptions = await page.locator('#add-u-op option').count();
    if (opOptions > 1) {
      const secondVal = await page.locator('#add-u-op option').nth(1).getAttribute('value');
      if (secondVal) await page.locator('#add-u-op').selectOption(secondVal);
    }
    await page.getByRole('button', { name: /^Create Account$/i }).click();
    await expect(page.getByText(uniqueEmail, { exact: true })).toBeVisible({ timeout: 10000 });

    // Log out of Admin and log in as the newly provisioned Inspector
    await page.goto('/admin/settings');
    await page.getByRole('button', { name: /Sign Out/i }).click();
    await expect(page).toHaveURL('/');

    await page.goto('/auth/login');
    await page.locator('#login-email').fill(uniqueEmail);
    await page.locator('#login-password').fill(initialInspPass);
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/inspector/);
    await expect(page.getByRole('heading', { name: /Inspector Boarding Desk/i })).toBeVisible();

    // Update profile and change password
    await page.goto('/inspector/profile');
    await page.locator('#ip-name').fill('Updated Gate Inspector');
    await page.getByRole('button', { name: /Save Profile/i }).click();
    await expect(page.getByText(/Updated Gate Inspector/).first()).toBeVisible();

    await page.locator('#ip-cp').fill(initialInspPass);
    await page.locator('#ip-np').fill('NewInspPass99!');
    await page.locator('#ip-cnp').fill('NewInspPass99!');
    await page.getByRole('button', { name: /Update Password/i }).click();
    await expect(page.getByText(/Password updated successfully/i)).toBeVisible();

    await page.getByRole('button', { name: /Sign Out/i }).click();
    await expect(page).toHaveURL('/');
    await page.goto('/auth/login');
    await page.locator('#login-email').fill(uniqueEmail);
    await page.locator('#login-password').fill('NewInspPass99!');
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/inspector/);
  });
});
