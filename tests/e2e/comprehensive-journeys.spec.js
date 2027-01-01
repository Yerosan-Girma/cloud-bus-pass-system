import { test, expect } from '@playwright/test';

async function apiLogin(request, email, password) {
  const res = await request.post('/api/v1/auth/login', { data: { email, password } });
  expect(res.status()).toBe(200);
  return (await res.json()).data;
}

async function uiLogin(page, email, password) {
  await page.goto('/auth/login');
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.locator('form button[type="submit"]').click();
}

test.describe('BusGo Cloud Comprehensive End-to-End Business Journeys', () => {
  test('Journeys 4 & 8: Book ticket -> change seat via ExchangeDialog -> Inspector scans new QR once & rejects duplicate replay', async ({ page, request }) => {
    const admin = await apiLogin(request, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
    const suffix = `${Date.now()}${Math.floor(Math.random() * 100)}`;
    const inspEmail = `e2e.j4.insp.${suffix}@example.com`;
    const inspPass = 'J4InspPass#1';
    const paxEmail = `e2e.j4.pax.${suffix}@example.com`;
    const paxPass = 'J4PaxPass#1';

    await request.post('/api/v1/admin/users', {
      headers: { Authorization: `Bearer ${admin.accessToken}` },
      data: {
        email: inspEmail,
        fullName: 'Journey 4 Inspector',
        role: 'INSPECTOR',
        password: inspPass,
        operatorId: '20000000-0000-4000-8000-000000000001'
      }
    });

    const reg = await request.post('/api/v1/auth/register', {
      data: { email: paxEmail, fullName: 'Journey 4 Passenger', phone: `+25192${suffix.slice(-7)}`, password: paxPass }
    });
    expect(reg.status()).toBe(201);
    const pax = (await reg.json()).data;

    // Book & confirm a seat via UI
    await uiLogin(page, paxEmail, paxPass);
    await expect(page).toHaveURL(/\/passenger/);
    await page.goto('/trips/80000000-0000-4000-8000-000000000001');
    await page.locator('button[aria-label*="- AVAILABLE"]').last().click();
    await page.getByRole('button', { name: /Continue to Checkout/i }).click();
    await expect(page).toHaveURL(/\/checkout/);
    await page.locator('form input[type="checkbox"]').check();
    await page.getByRole('button', { name: /Confirm Hold & Proceed to Payment/i }).click();
    await expect(page).toHaveURL(/\/payment\/status/);
    await page.getByRole('button', { name: /Simulate Success Webhook/i }).click();
    await expect(page.getByText(/Issued Digital Tickets/i)).toBeVisible({ timeout: 15000 });

    // Record old QR reference before exchange
    const beforeTicketsRes = await request.get('/api/v1/tickets/me', {
      headers: { Authorization: `Bearer ${pax.accessToken}` }
    });
    const oldTicket = (await beforeTicketsRes.json()).data[0];

    // Journey 8: Exchange seat in Passenger Bookings UI
    await page.goto('/passenger/bookings');
    await page.getByRole('button', { name: /Change seats or departure/i }).first().click();
    const exchangeSelect = page.locator('form select').nth(1);
    const optionVal = await exchangeSelect.locator('option').nth(1).getAttribute('value');
    await exchangeSelect.selectOption(optionVal);
    await page.getByRole('button', { name: /Confirm exchange/i }).click();
    await expect(page.getByText(/Reservation updated/i)).toBeVisible({ timeout: 10000 });

    const afterTicketsRes = await request.get('/api/v1/tickets/me', {
      headers: { Authorization: `Bearer ${pax.accessToken}` }
    });
    const newTicket = (await afterTicketsRes.json()).data.find((t) => t.id === oldTicket.id);
    expect(newTicket.qrToken).not.toBe(oldTicket.qrToken);
    expect(newTicket.reissueCount).toBeGreaterThanOrEqual(1);

    // Journey 4: Inspector scans new QR (VALID), rejects old QR and rejects second scan of new QR
    await page.goto('/passenger/profile');
    await page.getByRole('button', { name: /Sign Out of Current Session/i }).click();
    await expect(page).toHaveURL('/');

    await uiLogin(page, inspEmail, inspPass);
    await expect(page).toHaveURL(/\/inspector/);
    await page.goto('/inspector/scan');

    await page.locator('#insp-qr').fill(oldTicket.qrToken);
    await page.getByRole('button', { name: /Verify & Board Ticket/i }).click();
    await expect(page.getByText(/Rejected/i)).toBeVisible({ timeout: 10000 });

    await page.getByRole('button', { name: /Next Scan/i }).click();
    await page.locator('#insp-qr').fill(newTicket.qrToken);
    await page.getByRole('button', { name: /Verify & Board Ticket/i }).click();
    await expect(page.getByText(/Valid — Boarding Approved/i)).toBeVisible({ timeout: 10000 });

    // Second scan of same valid QR -> Rejected ALREADY_USED
    await page.getByRole('button', { name: /Next Scan/i }).click();
    await page.locator('#insp-qr').fill(newTicket.qrToken);
    await page.getByRole('button', { name: /Verify & Board Ticket/i }).click();
    await expect(page.getByText(/Already Used — Reject Replay/i)).toBeVisible({ timeout: 10000 });
  });

  test('Journeys 5, 7 & 9: Support ticket + Refund approval + User suspension & reactivation across Admin & Passenger portals', async ({ page, request }) => {
    test.setTimeout(90000);
    const suffix = `${Date.now()}${Math.floor(Math.random() * 100)}`;
    const paxEmail = `e2e.j5.pax.${suffix}@example.com`;
    const paxPass = 'J5PaxPass#1';
    const reg = await request.post('/api/v1/auth/register', {
      data: { email: paxEmail, fullName: 'Journey 5 Passenger', phone: `+25193${suffix.slice(-7)}`, password: paxPass }
    });
    expect(reg.status()).toBe(201);

    await uiLogin(page, paxEmail, paxPass);
    await expect(page).toHaveURL(/\/passenger/);

    const subjectText = `Need help with itinerary ${suffix}`;
    const replyText = `Departure departs from Mercato Gate 2 [${suffix}].`;

    // Journey 7: Passenger submits Support inquiry on /contact
    await page.goto('/contact');
    await page.locator('#contact-name').fill('Journey 5 Passenger');
    await page.locator('#contact-email').fill(paxEmail);
    await page.locator('#contact-subject').fill(subjectText);
    await page.locator('#contact-msg').fill('Please verify my departure platform details.');
    await page.getByRole('button', { name: /Submit Support Inquiry/i }).click();
    await expect(page.getByRole('heading', { name: /Inquiry Recorded/i })).toBeVisible({ timeout: 10000 });

    // Journey 5 (Part A): Passenger books ticket & submits Refund request
    await page.goto('/trips/80000000-0000-4000-8000-000000000001');
    await page.locator('button[aria-label*="- AVAILABLE"]').last().click();
    await page.getByRole('button', { name: /Continue to Checkout/i }).click();
    await page.locator('form input[type="checkbox"]').check();
    await page.getByRole('button', { name: /Confirm Hold & Proceed to Payment/i }).click();
    await expect(page).toHaveURL(/\/payment\/status/);
    await page.getByRole('button', { name: /Simulate Success Webhook/i }).click();
    await expect(page.getByText(/Issued Digital Tickets/i)).toBeVisible({ timeout: 15000 });

    await page.goto('/passenger/bookings');
    await page.getByRole('button', { name: /Request Refund/i }).first().click();
    await page.getByRole('button', { name: /Submit Refund Request/i }).click();
    await expect(page.getByText(/Refund request submitted/i)).toBeVisible({ timeout: 10000 });

    await page.goto('/passenger/profile');
    await page.getByRole('button', { name: /Sign Out of Current Session/i }).click();
    await expect(page).toHaveURL('/');

    // Admin logs in to approve refund, reply/resolve support inquiry, suspend & reactivate passenger
    await uiLogin(page, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/admin/);

    await page.goto('/admin/refunds');
    const approveBtn = page.locator('tr', { hasText: paxEmail }).getByRole('button', { name: /^Approve$/i }).first();
    await expect(approveBtn).toBeVisible();
    await approveBtn.click();
    await page.getByRole('button', { name: /^Confirm$/i }).click();
    await expect(page.getByText(/Refund status updated to COMPLETED/i)).toBeVisible({ timeout: 10000 });

    await page.goto('/admin/support');
    await expect(page.getByText(subjectText).first()).toBeVisible();
    const supportCard = page.locator('section.rounded-2xl', { hasText: subjectText }).first();
    await supportCard.getByLabel('Reply').fill(replyText);
    await supportCard.getByRole('button', { name: /Send reply/i }).click();
    await expect(page.getByText(replyText)).toBeVisible({ timeout: 10000 });
    await supportCard.getByLabel('Inquiry status').selectOption('RESOLVED');

    // Journey 9: Admin suspends passenger, verifies login blocked, then reactivates passenger
    await page.goto('/admin/users');
    await page.getByPlaceholder(/Search name or email/i).fill(paxEmail);
    await expect(page.getByText(paxEmail)).toBeVisible();
    await page.getByRole('button', { name: /^Suspend$/i }).first().click();
    await page.getByRole('button', { name: /^Confirm$/i }).click();
    await expect(page.getByRole('button', { name: /^Activate$/i }).first()).toBeVisible({ timeout: 10000 });

    await page.goto('/admin/settings');
    await page.getByRole('button', { name: /Sign Out/i }).click();
    await expect(page).toHaveURL('/');

    // Blocked login check while suspended
    await uiLogin(page, paxEmail, paxPass);
    await expect(page.getByText(/Account is suspended/i)).toBeVisible({ timeout: 10000 });

    // Reactivate as Admin
    await uiLogin(page, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/admin/);
    await page.goto('/admin/users');
    await page.getByPlaceholder(/Search name or email/i).fill(paxEmail);
    await page.getByRole('button', { name: /^Activate$/i }).first().click();
    await page.getByRole('button', { name: /^Confirm$/i }).click();
    await expect(page.getByRole('button', { name: /^Suspend$/i }).first()).toBeVisible({ timeout: 10000 });

    await page.goto('/admin/settings');
    await page.getByRole('button', { name: /Sign Out/i }).click();
    await expect(page).toHaveURL('/');

    // Passenger logs back in -> reads Admin reply & Refund Notification
    await uiLogin(page, paxEmail, paxPass);
    await expect(page).toHaveURL(/\/passenger/);
    await page.goto('/passenger/support');
    await expect(page.getByText(replyText)).toBeVisible();
    await page.goto('/passenger/notifications');
    await expect(page.getByText(/Refund Processed/i).first()).toBeVisible();
  });

  test('Journeys 2, 3 & 6: Operator fleet/route/fare/trip workflow -> Inspector pass validation -> Operator trip cancellation', async ({ page, request }) => {
    test.setTimeout(90000);
    const admin = await apiLogin(request, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
    const suffix = Date.now();
    const opEmail = `e2e.j3.op.${suffix}@example.com`;
    const opPass = 'J3OpPass#1';
    const inspEmail = `e2e.j3.insp.${suffix}@example.com`;
    const inspPass = 'J3InspPass#1';
    const paxEmail = `e2e.j2.pax.${suffix}@example.com`;
    const paxPass = 'J2PaxPass#1';

    await request.post('/api/v1/admin/users', {
      headers: { Authorization: `Bearer ${admin.accessToken}` },
      data: {
        email: opEmail,
        fullName: 'Journey 3 Operator',
        role: 'OPERATOR',
        password: opPass,
        operatorId: '20000000-0000-4000-8000-000000000001'
      }
    });
    await request.post('/api/v1/admin/users', {
      headers: { Authorization: `Bearer ${admin.accessToken}` },
      data: {
        email: inspEmail,
        fullName: 'Journey 3 Inspector',
        role: 'INSPECTOR',
        password: inspPass,
        operatorId: '20000000-0000-4000-8000-000000000001'
      }
    });
    const paxReg = await request.post('/api/v1/auth/register', {
      data: { email: paxEmail, fullName: 'Journey 2 Pass User', phone: `+25194${String(suffix).slice(-7)}`, password: paxPass }
    });
    expect(paxReg.status()).toBe(201);
    const paxToken = (await paxReg.json()).data.accessToken;

    // Journey 3: Operator UI registers bus, schedules trip, checks manifest
    await uiLogin(page, opEmail, opPass);
    await expect(page).toHaveURL(/\/operator/);

    const plate = `ET-E2E-${String(suffix).slice(-4)}`;
    await page.goto('/operator/buses');
    await page.getByRole('button', { name: /Register New Bus/i }).click();
    await page.locator('#nb-plate').fill(plate);
    await page.locator('#nb-model').fill('Scania E2E Tourer');
    await page.locator('#nb-seats').fill('12');
    await page.getByRole('button', { name: /^Register Bus$/i }).click();
    await expect(page.getByText(plate, { exact: true })).toBeVisible({ timeout: 10000 });

    // Schedule isolated future trip on this new bus
    await page.goto('/operator/trips');
    const routeOption = await page.locator('#tr-route option').nth(1).getAttribute('value');
    await page.locator('#tr-route').selectOption(routeOption);
    const busOptionVal = await page.locator(`#tr-bus option:has-text("${plate}")`).getAttribute('value');
    await page.locator('#tr-bus').selectOption(busOptionVal);

    const dep = new Date(Date.now() + 96 * 3600_000);
    const arr = new Date(Date.now() + 98 * 3600_000);
    const fmtLocal = (d) => {
      const pad = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    await page.locator('#tr-dep').fill(fmtLocal(dep));
    await page.locator('#tr-arr').fill(fmtLocal(arr));
    await page.getByRole('button', { name: /^Schedule Trip$/i }).click();
    await expect(page.getByText(plate, { exact: true })).toBeVisible({ timeout: 10000 });

    // Resolve scheduled trip ID for Journey 2 & Journey 6
    const opApi = await apiLogin(request, opEmail, opPass);
    const opTrips = (await (await request.get('/api/v1/operator/trips', {
      headers: { Authorization: `Bearer ${opApi.accessToken}` }
    })).json()).data;
    const newTrip = opTrips.find((t) => t.bus?.plateNumber === plate);
    expect(newTrip).toBeDefined();

    // Journey 2: Passenger buys Daily Unlimited pass & Inspector validates pass against newTrip
    const passPurchase = await request.post('/api/v1/passes/purchase', {
      headers: { Authorization: `Bearer ${paxToken}` },
      data: {
        planId: '70000000-0000-4000-8000-000000000001',
        idempotencyKey: `e2e-j2-${suffix}`,
        simulateOutcome: 'SUCCEEDED'
      }
    });
    expect(passPurchase.status()).toBe(201);
    const busPass = (await passPurchase.json()).data.busPass;
    expect(busPass.status).toBe('INACTIVE');

    const activateRes = await request.post(`/api/v1/passes/${busPass.id}/activate`, {
      headers: { Authorization: `Bearer ${paxToken}` }
    });
    expect(activateRes.status()).toBe(200);
    expect((await activateRes.json()).data.busPass.status).toBe('ACTIVE');

    // Sign out Operator -> Inspector validates pass via /inspector/validate-pass
    await page.goto('/operator/settings');
    await page.getByRole('button', { name: /Sign Out/i }).click();
    await expect(page).toHaveURL('/');

    await uiLogin(page, inspEmail, inspPass);
    await expect(page).toHaveURL(/\/inspector/);
    await page.goto('/inspector/validate-pass');
    await page.locator('#insp-trip').selectOption(newTrip.id);
    await page.locator('#insp-ref').fill(busPass.passReference);
    await page.getByRole('button', { name: /Verify Bus Pass/i }).click();
    await expect(page.getByText(/Valid — Boarding Approved/i)).toBeVisible({ timeout: 10000 });

    const passDetailRes = await request.get(`/api/v1/passes/${busPass.id}`, {
      headers: { Authorization: `Bearer ${paxToken}` }
    });
    expect(passDetailRes.status()).toBe(200);
    const passDetail = (await passDetailRes.json()).data.busPass;
    expect(Array.isArray(passDetail.usages)).toBe(true);
    expect(passDetail.usages.length).toBeGreaterThanOrEqual(1);

    // Journey 6: Operator cancels the isolated test trip -> verifies CANCELLED status
    await page.goto('/inspector/profile');
    await page.getByRole('button', { name: /Sign Out/i }).click();
    await expect(page).toHaveURL('/');

    await uiLogin(page, opEmail, opPass);
    await expect(page).toHaveURL(/\/operator/);
    await page.goto('/operator/trips');
    const tripCard = page.locator('div.rounded-2xl', { hasText: plate }).first();
    await tripCard.getByRole('button', { name: /Cancel Trip/i }).click();
    await page.getByRole('button', { name: /^Confirm$/i }).click();
    await expect(tripCard.getByText('CANCELLED')).toBeVisible({ timeout: 10000 });
  });
});
