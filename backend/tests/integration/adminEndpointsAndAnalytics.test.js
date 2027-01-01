import request from 'supertest';
import app from '../../src/app.js';
import {
  sequelize,
  User,
  RefreshToken,
  AuditLog,
  TransactionalOutboxEvent,
  Notification,
  BusOperator,
  OperatorStaff,
  Station,
  Bus,
  BusSeat,
  Route,
  FareRule,
  FareVersion,
  Trip,
  TripSeat,
  Booking,
  BookingSeat,
  Payment,
  Ticket,
  BusPassPlan,
  BusPass,
  PassUsage
} from '../../src/models/index.js';

describe('Admin Paginated Lists, Security Field Exclusion, and Analytics Endpoints', () => {
  const tag = String(Date.now()).slice(-7);
  const password = 'Password123!';
  const createdIds = {
    users: [],
    operators: [],
    stations: [],
    buses: [],
    routes: [],
    trips: [],
    bookings: [],
    payments: [],
    tickets: [],
    plans: [],
    passes: []
  };

  let adminToken;
  let operatorToken;
  let passengerToken;

  beforeAll(async () => {
    const regAdmin = await request(app).post('/api/v1/auth/register').send({
      email: `adm.${tag}@test.local`,
      phone: `+25191${tag.slice(-7)}`,
      fullName: 'Test System Admin',
      password
    });
    expect(regAdmin.status).toBe(201);
    const adminUser = regAdmin.body.data.user;
    createdIds.users.push(adminUser.id);
    await User.update({ role: 'ADMIN' }, { where: { id: adminUser.id } });
    const loginAdmin = await request(app).post('/api/v1/auth/login').send({
      email: adminUser.email,
      password
    });
    expect(loginAdmin.status).toBe(200);
    adminToken = loginAdmin.body.data.accessToken;

    const regOp = await request(app).post('/api/v1/auth/register').send({
      email: `op.${tag}@test.local`,
      phone: `+25192${tag.slice(-7)}`,
      fullName: 'Test Carrier Owner',
      password
    });
    expect(regOp.status).toBe(201);
    const opUser = regOp.body.data.user;
    createdIds.users.push(opUser.id);
    await User.update({ role: 'OPERATOR' }, { where: { id: opUser.id } });
    const loginOp = await request(app).post('/api/v1/auth/login').send({
      email: opUser.email,
      password
    });
    expect(loginOp.status).toBe(200);
    operatorToken = loginOp.body.data.accessToken;

    const regPass = await request(app).post('/api/v1/auth/register').send({
      email: `pax.${tag}@test.local`,
      phone: `+25193${tag.slice(-7)}`,
      fullName: 'Test Passenger',
      password
    });
    expect(regPass.status).toBe(201);
    createdIds.users.push(regPass.body.data.user.id);
    passengerToken = regPass.body.data.accessToken;

    const opRes = await request(app)
      .post('/api/v1/admin/operators')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ownerUserId: opUser.id,
        name: `Selam Analytics ${tag}`,
        code: `SA${tag}`,
        contactEmail: `contact.${tag}@test.local`,
        contactPhone: `+25194${tag.slice(-7)}`,
        licenseNumber: `LIC-${tag}`
      });
    expect(opRes.status).toBe(201);
    const operatorId = opRes.body.data.operator.id;
    createdIds.operators.push(operatorId);

    const st1 = await request(app)
      .post('/api/v1/admin/stations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Origin ${tag}`, city: 'Addis Ababa', code: `O${tag}` });
    const st2 = await request(app)
      .post('/api/v1/admin/stations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Dest ${tag}`, city: 'Hawassa', code: `D${tag}` });
    expect(st1.status).toBe(201);
    expect(st2.status).toBe(201);
    createdIds.stations.push(st1.body.data.station.id, st2.body.data.station.id);

    const busRes = await request(app)
      .post('/api/v1/operator/buses')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        plateNumber: `AA-${tag}`,
        model: 'Yutong Test Coach',
        seatLayoutType: 'STANDARD_2X2',
        totalSeats: 12,
        amenities: { wifi: true, ac: true, usbCharging: true, recliner: false }
      });
    expect(busRes.status).toBe(201);
    createdIds.buses.push(busRes.body.data.bus.id);

    const routeRes = await request(app)
      .post('/api/v1/operator/routes')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        originStationId: st1.body.data.station.id,
        destinationStationId: st2.body.data.station.id,
        routeCode: `RT-${tag}`,
        name: `Addis Hawassa ${tag}`,
        distanceKm: 275,
        estimatedDurationMinutes: 240
      });
    expect(routeRes.status).toBe(201);
    const routeId = routeRes.body.data.route.id;
    createdIds.routes.push(routeId);

    const fareRes = await request(app)
      .post('/api/v1/operator/fares')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        routeId,
        seatType: 'REGULAR',
        baseFareMinor: 45000,
        discountMinor: 0,
        serviceFeeMinor: 2500,
        currency: 'ETB'
      });
    expect(fareRes.status).toBe(201);

    const dep = new Date(Date.now() + 48 * 3600_000).toISOString();
    const arr = new Date(Date.now() + 52 * 3600_000).toISOString();
    const tripRes = await request(app)
      .post('/api/v1/operator/trips')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        routeId,
        busId: busRes.body.data.bus.id,
        departureTime: dep,
        arrivalTime: arr
      });
    expect(tripRes.status).toBe(201);
    const tripId = tripRes.body.data.trip.id;
    createdIds.trips.push(tripId);

    const seatsRes = await request(app).get(`/api/v1/trips/${tripId}/seats`);
    expect(seatsRes.status).toBe(200);
    const firstSeatId = seatsRes.body.data.seats[0].id;

    const bkRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        tripId,
        seatIds: [firstSeatId],
        passengerName: 'Test Passenger',
        passengerPhone: `+25193${tag.slice(-7)}`,
        passengerEmail: `pax.${tag}@test.local`,
        idempotencyKey: `bk-adm-${tag}`
      });
    expect(bkRes.status).toBe(201);
    const bookingId = bkRes.body.data.booking.id;
    createdIds.bookings.push(bookingId);

    const payRes = await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        bookingId,
        idempotencyKey: `pay-adm-${tag}`,
        simulateOutcome: 'PENDING'
      });
    expect(payRes.status).toBe(201);
    const paymentId = payRes.body.data.payment.id;
    createdIds.payments.push(paymentId);

    const simRes = await request(app)
      .post(`/api/v1/payments/${paymentId}/simulate`)
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        outcome: 'SUCCEEDED',
        eventId: `wh-adm-${tag}`
      });
    expect(simRes.status).toBe(200);

    const planRes = await request(app)
      .post('/api/v1/passes/plans')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Weekly Test ${tag}`,
        planType: 'WEEKLY',
        priceMinor: 75000,
        currency: 'ETB',
        validityDays: 7,
        maxRides: 14,
        activationMode: 'ON_PURCHASE',
        operatorId
      });
    expect(planRes.status).toBe(201);
    const planId = planRes.body.data.plan.id;
    createdIds.plans.push(planId);

    const passRes = await request(app)
      .post('/api/v1/passes/purchase')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        planId,
        idempotencyKey: `pass-adm-${tag}`,
        simulateOutcome: 'SUCCEEDED'
      });
    expect([200, 201]).toContain(passRes.status);
    if (passRes.body.data.busPass?.id) {
      createdIds.passes.push(passRes.body.data.busPass.id);
    }
    if (passRes.body.data.payment?.id) {
      createdIds.payments.push(passRes.body.data.payment.id);
    }
  }, 30000);

  afterAll(async () => {
    try {
      if (createdIds.passes.length) {
        await PassUsage.destroy({ where: { busPassId: createdIds.passes } });
      }
      if (createdIds.bookings.length) {
        await Ticket.destroy({ where: { bookingId: createdIds.bookings } });
        await BookingSeat.destroy({ where: { bookingId: createdIds.bookings } });
      }
      if (createdIds.trips.length) {
        await TripSeat.destroy({ where: { tripId: createdIds.trips } });
      }
      if (createdIds.users.length) {
        await Payment.destroy({ where: { userId: createdIds.users } });
        await BusPass.destroy({ where: { userId: createdIds.users } });
        await Notification.destroy({ where: { userId: createdIds.users } });
        await AuditLog.destroy({ where: { actorUserId: createdIds.users } });
        await RefreshToken.destroy({ where: { userId: createdIds.users } });
      }
      if (createdIds.bookings.length) {
        await Booking.destroy({ where: { id: createdIds.bookings } });
      }
      if (createdIds.trips.length) {
        await Trip.destroy({ where: { id: createdIds.trips } });
      }
      if (createdIds.routes.length) {
        const fareRules = await FareRule.findAll({ where: { routeId: createdIds.routes } });
        const ruleIds = fareRules.map((fr) => fr.id);
        if (ruleIds.length) {
          await FareVersion.destroy({ where: { fareRuleId: ruleIds } });
          await FareRule.destroy({ where: { id: ruleIds } });
        }
        await Route.destroy({ where: { id: createdIds.routes } });
      }
      if (createdIds.plans.length) {
        await BusPassPlan.destroy({ where: { id: createdIds.plans } });
      }
      if (createdIds.buses.length) {
        await BusSeat.destroy({ where: { busId: createdIds.buses } });
        await Bus.destroy({ where: { id: createdIds.buses } });
      }
      if (createdIds.operators.length) {
        await OperatorStaff.destroy({ where: { operatorId: createdIds.operators } });
        await BusOperator.destroy({ where: { id: createdIds.operators } });
      }
      if (createdIds.stations.length) {
        await Station.destroy({ where: { id: createdIds.stations } });
      }
      if (createdIds.users.length) {
        await TransactionalOutboxEvent.destroy({ where: { aggregateId: createdIds.users } });
        await User.destroy({ where: { id: createdIds.users } });
      }
    } finally {
      await sequelize.close();
    }
  }, 15000);

  test('non-admin role receives 403 Forbidden on admin list endpoints', async () => {
    for (const ep of ['/api/v1/admin/bookings', '/api/v1/admin/tickets', '/api/v1/admin/payments', '/api/v1/admin/passes']) {
      const res = await request(app).get(ep).set('Authorization', `Bearer ${passengerToken}`);
      expect(res.status).toBe(403);
    }
  });

  test('GET /admin/bookings supports pagination, search, status filter, and excludes ticket QR secrets', async () => {
    const res = await request(app)
      .get('/api/v1/admin/bookings?page=1&limit=10&status=CONFIRMED&search=Test%20Passenger')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta).toMatchObject({ page: 1, limit: 10 });
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    for (const bk of res.body.data) {
      for (const tk of bk.tickets || []) {
        expect(tk.tokenId).toBeUndefined();
        expect(tk.qrTokenHash).toBeUndefined();
      }
    }
  });

  test('GET /admin/tickets excludes tokenId and qrTokenHash from responses', async () => {
    const res = await request(app)
      .get('/api/v1/admin/tickets?page=1&limit=20')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta).toBeDefined();
    for (const ticket of res.body.data) {
      expect(ticket.tokenId).toBeUndefined();
      expect(ticket.qrTokenHash).toBeUndefined();
    }
  });

  test('GET /admin/payments filters by provider and status accurately', async () => {
    const res = await request(app)
      .get('/api/v1/admin/payments?page=1&limit=10&status=SUCCEEDED&provider=MOCK')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta).toBeDefined();
  });

  test('GET /admin/passes excludes tokenId and qrTokenHash and finds issued commuter passes', async () => {
    const res = await request(app)
      .get(`/api/v1/admin/passes?page=1&limit=10&search=${encodeURIComponent(`pax.${tag}`)}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    for (const pass of res.body.data) {
      expect(pass.tokenId).toBeUndefined();
      expect(pass.qrTokenHash).toBeUndefined();
    }
  });

  test('GET /admin/dashboard and GET /operator/reports/revenue include enriched trend and route analytics', async () => {
    const dashRes = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dashRes.status).toBe(200);
    const dash = dashRes.body.data;
    expect(dash.overview).toBeDefined();
    expect(Array.isArray(dash.trends)).toBe(true);
    expect(dash.trends.length).toBe(14);
    expect(Array.isArray(dash.routePerformance)).toBe(true);
    expect(Array.isArray(dash.operatorPerformance)).toBe(true);
    expect(Array.isArray(dash.recentTransactions)).toBe(true);

    const revRes = await request(app)
      .get('/api/v1/operator/reports/revenue')
      .set('Authorization', `Bearer ${operatorToken}`);
    expect(revRes.status).toBe(200);
    const rev = revRes.body.data;
    expect(rev.confirmedBookings).toBeGreaterThanOrEqual(1);
    expect(rev.totalRevenueMinor).toBeGreaterThan(0);
    expect(Array.isArray(rev.dailyTrend)).toBe(true);
    expect(rev.dailyTrend.length).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(rev.routeBreakdown)).toBe(true);
    expect(rev.routeBreakdown.length).toBeGreaterThanOrEqual(1);

    // DLQ queue metrics resolve queue names (not undefined) cleanly in cloud monitoring
    const dlqMetrics = (dash.systemHealth?.queueStatus || []).filter((q) => String(q.queueName).includes('dlq'));
    expect(dlqMetrics).toHaveLength(2);
    expect(dlqMetrics.every((q) => Boolean(q.queueName))).toBe(true);
  });

  test('GET /api/v1/trips rejects identical origin & destination and respects Africa/Addis_Ababa date filter', async () => {
    const sameRes = await request(app).get('/api/v1/trips?origin=Adama&destination=adama');
    expect(sameRes.status).toBe(400);
    expect(sameRes.body.code).toBe('SAME_ORIGIN_DESTINATION');

    const dateRes = await request(app).get('/api/v1/trips?origin=Addis&destination=Hawassa&travelDate=2027-01-01');
    expect(dateRes.status).toBe(200);
    expect(Array.isArray(dateRes.body.data)).toBe(true);
  });
});
