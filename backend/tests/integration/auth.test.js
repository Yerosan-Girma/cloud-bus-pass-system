import request from 'supertest';
import crypto from 'node:crypto';
import app from '../../src/app.js';
import {
  sequelize,
  User,
  RefreshToken,
  AuditLog,
  TransactionalOutboxEvent,
  OperatorStaff
} from '../../src/models/index.js';
import { AuthService } from '../../src/services/auth/auth.service.js';

function extractCookieMap(setCookieHeaders = []) {
  const cookies = {};
  for (const header of setCookieHeaders) {
    const [pair] = header.split(';');
    const eqIndex = pair.indexOf('=');
    if (eqIndex > 0) {
      const name = pair.slice(0, eqIndex).trim();
      const value = decodeURIComponent(pair.slice(eqIndex + 1).trim());
      cookies[name] = value;
    }
  }
  return cookies;
}

describe('Phase 2A Authentication, Session Rotation, CSRF, Lockout & RBAC', () => {
  const createdUserIds = [];

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await OperatorStaff.destroy({ where: { userId: createdUserIds } });
      await RefreshToken.destroy({ where: { userId: createdUserIds } });
      await TransactionalOutboxEvent.destroy({ where: { aggregateId: createdUserIds } });
      await AuditLog.destroy({ where: { actorUserId: createdUserIds } });
      await User.destroy({ where: { id: createdUserIds } });
    }
    await sequelize.close();
  });

  test('verification codes are single use and never returned in the user profile', async () => {
    const email = 'verify.' + Date.now() + '@test.local';
    const res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Verification Test', email, password: 'Password123!'
    }).expect(201);
    const { user, accessToken } = res.body.data;
    createdUserIds.push(user.id);
    let code;
    await new AuthService().requestVerification(user.id, async (to, subject, body) => {
      expect(to).toBe(email);
      code = body.slice(-16);
    });
    const confirm = value => request(app).post('/api/v1/auth/verification/confirm')
      .set('Authorization', 'Bearer ' + accessToken).send({ code: value });
    await confirm('0'.repeat(16)).expect(400);
    await confirm(code).expect(204);
    await confirm(code).expect(400);
    const profile = await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer ' + accessToken);
    expect(profile.body.data.user.emailVerifiedAt).toBeTruthy();
    expect(profile.body.data.user.verificationHash).toBeUndefined();
  });

  test('register -> login -> profile -> refresh rotation -> reuse detection -> logout', async () => {
    const uniqueEmail = `passenger.${Date.now()}@test.local`;
    const password = 'Password123!';

    // 1. Register (cannot self-assign ADMIN role)
    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: uniqueEmail,
      phone: `+2519${String(Date.now()).slice(-8)}`,
      fullName: 'Phase Two Passenger',
      password,
      role: 'ADMIN'
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.data.user.role).toBe('PASSENGER');
    expect(regRes.body.data.accessToken).toBeDefined();
    createdUserIds.push(regRes.body.data.user.id);

    const regCookies = extractCookieMap(regRes.headers['set-cookie']);
    expect(regCookies.refreshToken).toBeDefined();
    expect(regCookies.csrfToken).toBeDefined();

    // 2. Duplicate registration returns 409 Conflict
    const dupRes = await request(app).post('/api/v1/auth/register').send({
      email: uniqueEmail,
      fullName: 'Duplicate User',
      password
    });
    expect(dupRes.status).toBe(409);

    // 3. Authenticated profile GET and PATCH
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${regRes.body.data.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe(uniqueEmail);

    const patchRes = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${regRes.body.data.accessToken}`)
      .send({ fullName: 'Updated Passenger Name' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.user.fullName).toBe('Updated Passenger Name');

    // 4. CSRF protection blocks cookie-based refresh without x-csrf-token header
    const noCsrfRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`refreshToken=${regCookies.refreshToken}; csrfToken=${regCookies.csrfToken}`]);
    expect(noCsrfRes.status).toBe(403);
    expect(noCsrfRes.body.code).toBe('CSRF_TOKEN_INVALID');

    // 5. Valid cookie-based refresh with matching x-csrf-token rotates tokens
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`refreshToken=${regCookies.refreshToken}; csrfToken=${regCookies.csrfToken}`])
      .set('x-csrf-token', regCookies.csrfToken);

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeDefined();
    expect(refreshRes.body.data.refreshToken).not.toBe(regCookies.refreshToken);

    const rotatedCookies = extractCookieMap(refreshRes.headers['set-cookie']);

    // 6. Replaying old rotated refresh token triggers family revocation (reuse detection)
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: regCookies.refreshToken });
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.code).toBe('REFRESH_TOKEN_REUSE');

    // The newer rotated token in the same family must also now be revoked
    const afterReuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotatedCookies.refreshToken });
    expect(afterReuseRes.status).toBe(401);

    // 7. Login & logout flow
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: uniqueEmail, password });
    expect(loginRes.status).toBe(200);
    const loginCookies = extractCookieMap(loginRes.headers['set-cookie']);

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', [`refreshToken=${loginCookies.refreshToken}; csrfToken=${loginCookies.csrfToken}`])
      .set('x-csrf-token', loginCookies.csrfToken);
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.data.loggedOut).toBe(true);
  });

  test('account locks after 5 failed login attempts and recovers on password reset', async () => {
    const email = `lockout.${Date.now()}@test.local`;
    const reg = await request(app).post('/api/v1/auth/register').send({
      email,
      fullName: 'Lockout Test User',
      password: 'OldPassword123'
    });
    const userId = reg.body.data.user.id;
    createdUserIds.push(userId);

    for (let i = 0; i < 4; i += 1) {
      const fail = await request(app)
        .post('/api/v1/auth/login')
        .send({ email, password: 'WrongPassword123' });
      expect(fail.status).toBe(401);
    }

    const lockRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'WrongPassword123' });
    expect(lockRes.status).toBe(423);
    expect(lockRes.body.code).toBe('ACCOUNT_LOCKED');

    // Forgot password triggers outbox event and stores reset hash
    let capturedResetToken = null;
    const testAuthService = new AuthService({
      onPasswordResetToken: ({ token }) => {
        capturedResetToken = token;
      }
    });
    await testAuthService.forgotPassword({ email });
    expect(capturedResetToken).toBeTruthy();

    const outboxEvent = await TransactionalOutboxEvent.findOne({
      where: { aggregateId: userId, eventType: 'PASSWORD_RESET_REQUESTED' }
    });
    expect(outboxEvent).toBeTruthy();

    // Reset password via HTTP endpoint clears lock and invalidates old password
    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      token: capturedResetToken,
      newPassword: 'NewPassword456'
    });
    expect(resetRes.status).toBe(200);

    const newLoginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'NewPassword456' });
    expect(newLoginRes.status).toBe(200);
  });

  test('RBAC blocks PASSENGER from admin routes while ADMIN can suspend accounts', async () => {
    const passengerEmail = `rbac.passenger.${Date.now()}@test.local`;
    const adminEmail = `rbac.admin.${Date.now()}@test.local`;

    const pReg = await request(app).post('/api/v1/auth/register').send({
      email: passengerEmail,
      fullName: 'RBAC Passenger',
      password: 'Password123'
    });
    const passengerId = pReg.body.data.user.id;
    createdUserIds.push(passengerId);

    const aReg = await request(app).post('/api/v1/auth/register').send({
      email: adminEmail,
      fullName: 'RBAC Admin',
      password: 'Password123'
    });
    const adminId = aReg.body.data.user.id;
    createdUserIds.push(adminId);
    await User.update({ role: 'ADMIN' }, { where: { id: adminId } });

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: 'Password123' });
    const adminToken = adminLogin.body.data.accessToken;

    // Passenger blocked from admin endpoints
    const forbiddenRes = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${pReg.body.data.accessToken}`);
    expect(forbiddenRes.status).toBe(403);

    // Admin lists users and suspends passenger
    const listRes = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body.data)).toBe(true);

    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${passengerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED', reason: 'Policy violation test' });
    expect(suspendRes.status).toBe(200);

    // Suspended passenger blocked on protected routes and login
    const suspendedMe = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${pReg.body.data.accessToken}`);
    expect(suspendedMe.status).toBe(403);

    const suspendedLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: passengerEmail, password: 'Password123' });
    expect(suspendedLogin.status).toBe(403);
  });

  test('login rate limiter returns HTTP 429 when threshold is exceeded', async () => {
    const email = `ratelimit.${crypto.randomUUID()}@test.local`;
    let got429 = false;
    for (let i = 0; i < 12; i += 1) {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .set('x-test-rate-limit', 'enforce')
        .send({ email, password: 'Password123' });
      if (res.status === 429) {
        got429 = true;
        expect(res.body.code).toBe('RATE_LIMIT_EXCEEDED');
        break;
      }
    }
    expect(got429).toBe(true);
  });

  test('Admin provisions operator & inspector by email; both log in, update profile & password, and access portals', async () => {
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.data.accessToken;

    const tag = `${Date.now()}.${Math.random().toString(36).slice(2, 6)}`;
    const opEmail = `op.created.${tag}@test.local`;
    const inspEmail = `insp.created.${tag}@test.local`;
    const operatorId = '20000000-0000-4000-8000-000000000001';

    // Non-admin cannot create users
    const passengerReg = await request(app).post('/api/v1/auth/register').send({
      email: `p.block.${tag}@test.local`,
      fullName: 'Normal Passenger',
      password: 'Password123!'
    });
    expect(passengerReg.status).toBe(201);
    createdUserIds.push(passengerReg.body.data.user.id);

    await request(app)
      .post('/api/v1/admin/users')
      .set('Authorization', `Bearer ${passengerReg.body.data.accessToken}`)
      .send({ email: opEmail, fullName: 'Blocked Create', role: 'OPERATOR' })
      .expect(403);

    // Admin adds Operator by email with a temporary initial password and links to operatorId
    const opInitialPass = 'OpTempInit#2027';
    const opCreate = await request(app)
      .post('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: opEmail,
        fullName: 'New Operator User',
        phone: `+25193${String(Date.now()).slice(-7)}`,
        role: 'OPERATOR',
        password: opInitialPass,
        operatorId
      });
    expect(opCreate.status).toBe(201);
    expect(opCreate.body.data.user.role).toBe('OPERATOR');
    createdUserIds.push(opCreate.body.data.user.id);

    // Admin adds Inspector by email with auto-generated temporary password
    const inspCreate = await request(app)
      .post('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: inspEmail,
        fullName: 'New Inspector User',
        role: 'INSPECTOR'
      });
    expect(inspCreate.status).toBe(201);
    expect(inspCreate.body.data.user.role).toBe('INSPECTOR');
    expect(typeof inspCreate.body.data.temporaryPassword).toBe('string');
    createdUserIds.push(inspCreate.body.data.user.id);

    // New Operator logs in, accesses operator dashboard, updates profile and changes password
    const opLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: opEmail, password: opInitialPass });
    expect(opLogin.status).toBe(200);
    const opToken = opLogin.body.data.accessToken;

    await request(app)
      .get('/api/v1/operator/buses')
      .set('Authorization', `Bearer ${opToken}`)
      .expect(200);

    // Operator assigns the newly created Inspector by email
    await request(app)
      .post('/api/v1/operator/staff')
      .set('Authorization', `Bearer ${opToken}`)
      .send({ email: inspEmail, staffRole: 'INSPECTOR' })
      .expect(201);

    const opPassChange = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${opToken}`)
      .send({ fullName: 'Updated Operator Manager', currentPassword: opInitialPass, newPassword: 'OpChanged99!' });
    expect(opPassChange.status).toBe(200);
    expect(opPassChange.body.data.user.fullName).toBe('Updated Operator Manager');

    await request(app).post('/api/v1/auth/login').send({ email: opEmail, password: opInitialPass }).expect(401);
    await request(app).post('/api/v1/auth/login').send({ email: opEmail, password: 'OpChanged99!' }).expect(200);

    // New Inspector logs in with temp password, changes password, and sees operator trips
    const inspLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: inspEmail, password: inspCreate.body.data.temporaryPassword });
    expect(inspLogin.status).toBe(200);
    const inspToken = inspLogin.body.data.accessToken;

    const inspTrips = await request(app)
      .get('/api/v1/inspector/trips')
      .set('Authorization', `Bearer ${inspToken}`);
    expect(inspTrips.status).toBe(200);
    expect(Array.isArray(inspTrips.body.data)).toBe(true);

    const inspPassChange = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${inspToken}`)
      .send({
        fullName: 'Verified Gate Inspector',
        currentPassword: inspCreate.body.data.temporaryPassword,
        newPassword: 'InspChanged88!'
      });
    expect(inspPassChange.status).toBe(200);

    await request(app).post('/api/v1/auth/login').send({ email: inspEmail, password: 'InspChanged88!' }).expect(200);
  });
});
