import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  { name: 'mobile-320', width: 320, height: 680 },
  { name: 'mobile-375', width: 375, height: 812 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'mobile-430', width: 430, height: 932 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'laptop-1024', width: 1024, height: 768 },
  { name: 'desktop-1280', width: 1280, height: 800 },
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'desktop-1920', width: 1920, height: 1080 }
];

async function assertNoBrokenImagesOrOverflow(page) {
  const result = await page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    const imgs = Array.from(document.querySelectorAll('img'));
    const brokenImgs = imgs
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.src);
    return {
      overflow,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      brokenImgs
    };
  });
  expect(result.brokenImgs, `Broken images detected: ${result.brokenImgs.join(', ')}`).toEqual([]);
  expect(
    result.overflow,
    `Horizontal overflow detected: scrollWidth=${result.scrollWidth} > innerWidth=${result.innerWidth}`
  ).toBe(false);
}

test.describe('BusGo Cloud Comprehensive UI & Responsive Verification', () => {
  test('Public pages render cleanly with zero console errors across viewports', async ({ page }) => {
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    const publicRoutes = ['/', '/search', '/passes', '/routes', '/about', '/contact', '/faq', '/terms', '/privacy'];
    for (const route of publicRoutes) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      await assertNoBrokenImagesOrOverflow(page);
    }

    // Check responsive breakpoints on Homepage and Search Trips
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await assertNoBrokenImagesOrOverflow(page);
      await page.goto('/search');
      await assertNoBrokenImagesOrOverflow(page);
    }

    expect(consoleErrors, `Console/Page errors: ${consoleErrors.join('; ')}`).toEqual([]);
  });

  test('Public navigation, auth pages, pass details, and 404 recovery work cleanly', async ({ page }) => {
    await page.goto('/auth/login');
    await expect(page.getByRole('heading', { name: /Welcome Back\./i })).toBeVisible();

    await page.goto('/auth/register');
    await expect(page.getByRole('heading', { name: /Create Account\./i })).toBeVisible();
    await page.locator('#reg-password').fill('Pass123!');
    await expect(page.getByText(/Password strength/i)).toBeVisible();

    await page.goto('/auth/forgot-password');
    await expect(page.getByRole('heading', { name: /Forgot Password/i })).toBeVisible();

    await page.goto('/passes');
    await page.getByRole('link', { name: /View Plan Details/i }).first().click();
    await expect(page).toHaveURL(/\/passes\//);
    await expect(page.getByText(/Usage Restrictions & Boarding Rules/i)).toBeVisible();

    await page.goto('/nonexistent-route-check');
    await expect(page.getByText(/Route or Page Not Found/i)).toBeVisible();
  });

  test('Role portals: Passenger, Operator, Inspector, and Admin dashboards & monitoring', async ({ page }) => {
    // 1. Passenger Portal
    await page.goto('/auth/login');
    await page.locator('#login-email').fill('passenger@cloudbus.local');
    await page.locator('#login-password').fill('LocalPass123!');
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/passenger/);
    await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible();
    await expect(page.getByText(/Search & Book/i)).toBeVisible();
    await page.goto('/passenger/bookings');
    await expect(page.getByRole('heading', { name: /My Bookings/i })).toBeVisible();
    await page.goto('/passenger/tickets');
    await expect(page.getByRole('heading', { name: /My Digital Tickets/i })).toBeVisible();
    await page.goto('/passenger/passes');
    await expect(page.getByRole('heading', { name: /My Bus Passes/i })).toBeVisible();
    await page.goto('/passenger/payments');
    await expect(page.getByRole('heading', { name: /Payments/i })).toBeVisible();

    // Unauthorized access to Admin should show 403 Access Restricted
    await page.goto('/admin');
    await expect(page.getByText(/Access Restricted/i)).toBeVisible();
    await page.getByRole('button', { name: /Return Home/i }).click();
    await expect(page).toHaveURL('/');

    // Logout & sign in as Operator
    await page.goto('/passenger/profile');
    await page.getByRole('button', { name: /Sign Out of Current Session/i }).click();

    await page.goto('/auth/login');
    await page.locator('#login-email').fill('operator@cloudbus.local');
    await page.locator('#login-password').fill('LocalPass123!');
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/operator/);
    await expect(page.getByRole('heading', { name: /Operator Dashboard/i })).toBeVisible();
    await expect(page.getByText(/Confirmed Revenue Trend/i)).toBeVisible();
    await page.goto('/operator/buses');
    await expect(page.getByRole('heading', { name: /Fleet & Buses/i })).toBeVisible();
    await page.goto('/operator/routes');
    await expect(page.getByRole('heading', { name: /^Routes$/i })).toBeVisible();
    await page.goto('/operator/trips');
    await expect(page.getByRole('heading', { name: /Trip Scheduling/i })).toBeVisible();
    await page.goto('/operator/fares');
    await expect(page.getByRole('heading', { name: /Fare Management/i })).toBeVisible();
    await page.goto('/operator/manifests');
    await expect(page.getByRole('heading', { name: /Bookings & Passenger Manifests/i })).toBeVisible();
    await page.goto('/operator/reports');
    await expect(page.getByRole('heading', { name: /Revenue Reports/i })).toBeVisible();
    await expect(page.getByText(/Daily Confirmed Revenue/i)).toBeVisible();

    // Sign in as Inspector (mobile viewport)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/operator/settings');
    await page.getByRole('button', { name: /Sign Out/i }).click();

    await page.goto('/auth/login');
    await page.locator('#login-email').fill('inspector@cloudbus.local');
    await page.locator('#login-password').fill('LocalPass123!');
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/inspector/);
    await expect(page.getByRole('heading', { name: /Inspector Boarding Desk/i })).toBeVisible();
    await assertNoBrokenImagesOrOverflow(page);
    await page.goto('/inspector/scan');
    await expect(page.getByText(/Scan Boarding Ticket QR/i)).toBeVisible();
    await assertNoBrokenImagesOrOverflow(page);

    // Sign in as Admin (desktop viewport) & test Cloud Monitoring
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: /Logout/i }).first().click();
    await page.goto('/auth/login');
    await page.locator('#login-email').fill('admin@cloudbus.local');
    await page.locator('#login-password').fill('LocalPass123!');
    await page.locator('form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByRole('heading', { name: /Administrator Console/i })).toBeVisible();
    await expect(page.getByText(/Orders & Finance/i)).toBeVisible();
    const menuFilter = page.getByLabel('Filter dashboard menu');
    await expect(menuFilter).toBeVisible();
    await menuFilter.fill('Monitoring');
    await expect(page.getByRole('link', { name: /System Monitoring/i })).toBeVisible();
    await menuFilter.fill('');
    await expect(page.getByText(/14-Day Booking Trend/i)).toBeVisible();
    await expect(page.getByText(/Recent Payment Transactions/i)).toBeVisible();

    await page.goto('/admin/bookings');
    await expect(page.getByRole('heading', { name: /Platform Bookings/i })).toBeVisible();
    await assertNoBrokenImagesOrOverflow(page);

    await page.goto('/admin/tickets');
    await expect(page.getByRole('heading', { name: /Digital Tickets & Validations/i })).toBeVisible();
    await assertNoBrokenImagesOrOverflow(page);

    await page.goto('/admin/payments');
    await expect(page.getByRole('heading', { name: /Payment Transactions & Reconciliations/i })).toBeVisible();
    await assertNoBrokenImagesOrOverflow(page);

    await page.goto('/admin/passes');
    await expect(page.getByRole('heading', { name: /Bus Passes & Plans/i })).toBeVisible();
    await page.getByRole('tab', { name: /Issued Bus Passes/i }).click();
    await assertNoBrokenImagesOrOverflow(page);

    await page.goto('/admin/stations');
    await expect(page.getByRole('heading', { name: /Station Management/i })).toBeVisible();

    await page.goto('/admin/fares');
    await expect(page.getByRole('heading', { name: /^Fare Policies$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Publish Fare Version/i })).toBeVisible();

    await page.goto('/admin/monitoring');
    await expect(page.getByRole('heading', { name: /Cloud & System Monitoring/i })).toBeVisible();
    await expect(page.getByText(/Live Infrastructure Health/i)).toBeVisible();
  });
});
