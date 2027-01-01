import request from 'supertest';
import crypto from 'node:crypto';
import app from '../../src/app.js';
import {
  sequelize,
  User,
  OperatorStaff,
  Bus,
  BusSeat,
  Trip,
  TripSeat,
  Booking,
  BookingSeat,
  Payment,
  Ticket,
  TicketValidation,
  BusPassPlan,
  BusPass,
  PassUsage,
  Notification,
  AuditLog,
  IdempotencyRecord,
  RefreshToken
} from '../../src/models/index.js';
import { signMockWebhookPayload } from '../../src/integrations/payment/mockPayment.provider.js';

const SEEDED_ROUTE_ADAMA = '50000000-0000-4000-8000-000000000001';
const SEEDED_OPERATOR_ID = '20000000-0000-4000-8000-000000000001';

describe('Phase 2H Concurrency Tests: Double Booking, Duplicate Webhooks, Simultaneous Ticket/Pass Scans', () => {
  const createdUserIds = [];
  const createdBusIds = [];
  const createdTripIds = [];
  const createdBookingIds = [];
  const createdPlanIds = [];
  const createdPassIds = [];

  let operatorToken;
  let inspectorToken;
  let passengerTokens = [];
  let tripId;
  let inspectorId;

  beforeAll(async () => {
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.data.accessToken;

    const tag = `${Date.now()}.${Math.random().toString(36).slice(2, 6)}`;
    const opPass = 'RaceOpPass#1';
    const inspPass = 'RaceInspPass#1';

    const opCreate = await request(app)
      .post('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: `race.op.${tag}@test.local`,
        fullName: 'Race Operator',
        role: 'OPERATOR',
        password: opPass,
        operatorId: SEEDED_OPERATOR_ID
      });
    expect(opCreate.status).toBe(201);
    createdUserIds.push(opCreate.body.data.user.id);

    const inspCreate = await request(app)
      .post('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: `race.insp.${tag}@test.local`,
        fullName: 'Race Inspector',
        role: 'INSPECTOR',
        password: inspPass,
        operatorId: SEEDED_OPERATOR_ID
      });
    expect(inspCreate.status).toBe(201);
    inspectorId = inspCreate.body.data.user.id;
    createdUserIds.push(inspectorId);

    const [opLogin, inspLogin] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({ email: opCreate.body.data.user.email, password: opPass }),
      request(app).post('/api/v1/auth/login').send({ email: inspCreate.body.data.user.email, password: inspPass })
    ]);
    operatorToken = opLogin.body.data.accessToken;
    inspectorToken = inspLogin.body.data.accessToken;

    // Register 8 distinct competing passenger accounts
    for (let i = 0; i < 8; i += 1) {
      const reg = await request(app).post('/api/v1/auth/register').send({
        email: `raceuser.${i}.${Date.now()}@test.local`,
        phone: `+251922${String(Date.now() + i).slice(-6)}`,
        fullName: `Concurrent Passenger ${i}`,
        password: 'Password123!'
      });
      passengerTokens.push(reg.body.data.accessToken);
      createdUserIds.push(reg.body.data.user.id);
    }

    const busRes = await request(app)
      .post('/api/v1/operator/buses')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        plateNumber: `ET-R-${Date.now().toString(36).toUpperCase()}`,
        model: 'Concurrency Test Bus',
        seatLayoutType: 'STANDARD_2X2',
        totalSeats: 8
      });
    createdBusIds.push(busRes.body.data.bus.id);

    const tripRes = await request(app)
      .post('/api/v1/operator/trips')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        routeId: SEEDED_ROUTE_ADAMA,
        busId: busRes.body.data.bus.id,
        inspectorUserId: inspectorId,
        departureTime: new Date(Date.now() + 120 * 3600_000).toISOString(),
        arrivalTime: new Date(Date.now() + 122 * 3600_000).toISOString()
      });
    tripId = tripRes.body.data.trip.id;
    createdTripIds.push(tripId);
  });

  afterAll(async () => {
    if (createdTripIds.length > 0) {
      await TicketValidation.destroy({ where: { tripId: createdTripIds } });
    }
    if (createdBookingIds.length > 0) {
      await Ticket.destroy({ where: { bookingId: createdBookingIds } });
      await Payment.destroy({ where: { bookingId: createdBookingIds } });
      await BookingSeat.destroy({ where: { bookingId: createdBookingIds } });
      await Booking.destroy({ where: { id: createdBookingIds } });
    }
    if (createdPassIds.length > 0) {
      await PassUsage.destroy({ where: { busPassId: createdPassIds } });
      await Payment.destroy({ where: { busPassId: createdPassIds } });
      await BusPass.destroy({ where: { id: createdPassIds } });
    }
    if (createdPlanIds.length > 0) {
      await BusPassPlan.destroy({ where: { id: createdPlanIds } });
    }
    if (createdTripIds.length > 0) {
      await TripSeat.destroy({ where: { tripId: createdTripIds } });
      await Trip.destroy({ where: { id: createdTripIds } });
    }
    if (createdBusIds.length > 0) {
      await BusSeat.destroy({ where: { busId: createdBusIds } });
      await Bus.destroy({ where: { id: createdBusIds } });
    }
    if (createdUserIds.length > 0) {
      await OperatorStaff.destroy({ where: { userId: createdUserIds } });
      await IdempotencyRecord.destroy({ where: { userId: createdUserIds } });
      await Notification.destroy({ where: { userId: createdUserIds } });
      await RefreshToken.destroy({ where: { userId: createdUserIds } });
      await AuditLog.destroy({ where: { actorUserId: createdUserIds } });
      await User.destroy({ where: { id: createdUserIds } });
    }
    await sequelize.close();
  });

  test('1. Only ONE passenger wins when 100 concurrent requests from 8 users attempt to reserve the exact same seat', async () => {
    const seatsRes = await request(app).get(`/api/v1/trips/${tripId}/seats`);
    const contestedSeat = seatsRes.body.data.seats[0];

    const attempts = await Promise.all(
      Array.from({ length: 100 }, (_, idx) => passengerTokens[idx % passengerTokens.length]).map((token, idx) =>
        request(app)
          .post('/api/v1/bookings')
          .set('Authorization', `Bearer ${token}`)
          .send({
            tripId,
            seatIds: [contestedSeat.id],
            passengerName: `Contender ${idx}`,
            passengerPhone: '+251911000999',
            passengerEmail: `contender${idx}@test.local`,
            idempotencyKey: `race-bk-${idx}-${crypto.randomUUID()}`
          })
      )
    );

    const winners = attempts.filter((r) => r.status === 201);
    const conflicts = attempts.filter((r) => r.status === 409);

    for (const w of winners) {
      createdBookingIds.push(w.body.data.booking.id);
    }

    expect(winners).toHaveLength(1);
    expect(conflicts).toHaveLength(99);

    const activeLocks = await BookingSeat.count({
      where: { tripSeatId: contestedSeat.id, isActiveLock: true }
    });
    expect(activeLocks).toBe(1);
  });

  test('2. Duplicate simultaneous webhooks produce exactly one booking confirmation and zero duplicate tickets', async () => {
    const seatsRes = await request(app).get(`/api/v1/trips/${tripId}/seats`);
    const freeSeat = seatsRes.body.data.seats.find((s) => s.status === 'AVAILABLE');

    const bkRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${passengerTokens[0]}`)
      .send({
        tripId,
        seatIds: [freeSeat.id],
        passengerName: 'Webhook Racer',
        passengerPhone: '+251911000888',
        passengerEmail: 'whracer@test.local',
        idempotencyKey: `race-whbk-${crypto.randomUUID()}`
      });
    expect(bkRes.status).toBe(201);
    const booking = bkRes.body.data.booking;
    createdBookingIds.push(booking.id);

    const payRes = await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${passengerTokens[0]}`)
      .send({
        bookingId: booking.id,
        idempotencyKey: `race-whpay-${crypto.randomUUID()}`,
        simulateOutcome: 'PENDING'
      });
    const payment = payRes.body.data.payment;

    const rawBody = JSON.stringify({
      eventId: 'concurrent-wh-evt-1',
      paymentReference: payment.paymentReference,
      status: 'SUCCEEDED',
      amountMinor: Number(payment.amountMinor),
      currency: payment.currency
    });
    const sig = signMockWebhookPayload(rawBody);

    const webhookResponses = await Promise.all(
      Array.from({ length: 5 }).map(() =>
        request(app)
          .post('/api/v1/payments/webhook')
          .set('Content-Type', 'application/json')
          .set('x-webhook-signature', sig)
          .send(rawBody)
      )
    );

    expect(webhookResponses.every((r) => r.status === 200)).toBe(true);
    const ticketsCount = await Ticket.count({ where: { bookingId: booking.id } });
    expect(ticketsCount).toBe(1);
  });

  test('3. Concurrent ticket scans allow only ONE valid boarding and reject all simultaneous replays', async () => {
    const seatsRes = await request(app).get(`/api/v1/trips/${tripId}/seats`);
    const freeSeat = seatsRes.body.data.seats.find((s) => s.status === 'AVAILABLE');

    const bkRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${passengerTokens[1]}`)
      .send({
        tripId,
        seatIds: [freeSeat.id],
        passengerName: 'Ticket Racer',
        passengerPhone: '+251911000777',
        passengerEmail: 'tktracer@test.local',
        idempotencyKey: `race-tkt-${crypto.randomUUID()}`
      });
    const bookingId = bkRes.body.data.booking.id;
    createdBookingIds.push(bookingId);

    await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${passengerTokens[1]}`)
      .send({
        bookingId,
        idempotencyKey: `race-tktpay-${crypto.randomUUID()}`,
        simulateOutcome: 'SUCCEEDED'
      });

    const tktRes = await request(app)
      .get('/api/v1/tickets/me')
      .set('Authorization', `Bearer ${passengerTokens[1]}`);
    const ticket = tktRes.body.data.find((t) => t.bookingId === bookingId);

    const scanResults = await Promise.all(
      Array.from({ length: 6 }).map(() =>
        request(app)
          .post('/api/v1/tickets/validate')
          .set('Authorization', `Bearer ${inspectorToken}`)
          .send({ qrToken: ticket.qrToken, tripId })
      )
    );

    const validScans = scanResults.filter((r) => r.status === 200);
    const rejectedScans = scanResults.filter((r) => r.status === 409);

    expect(validScans).toHaveLength(1);
    expect(rejectedScans).toHaveLength(5);
  });

  test('4. One debit per pass and departure, even with distinct scan keys', async () => {
    const planRes = await request(app)
      .post('/api/v1/passes/plans')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        name: 'Concurrency 2-Ride Pass',
        planType: 'MULTI_RIDE',
        priceMinor: 20000,
        validityDays: 7,
        maxRides: 2,
        activationMode: 'ON_PURCHASE'
      });
    expect(planRes.status).toBe(201);
    const plan = planRes.body.data.plan;
    createdPlanIds.push(plan.id);

    const buyRes = await request(app)
      .post('/api/v1/passes/purchase')
      .set('Authorization', `Bearer ${passengerTokens[2]}`)
      .send({
        planId: plan.id,
        idempotencyKey: `race-passbuy-${crypto.randomUUID()}`,
        simulateOutcome: 'SUCCEEDED'
      });
    const busPass = buyRes.body.data.busPass;
    createdPassIds.push(busPass.id);

    const passScans = await Promise.all(
      Array.from({ length: 5 }).map((_, i) =>
        request(app)
          .post('/api/v1/passes/validate')
          .set('Authorization', `Bearer ${inspectorToken}`)
          .send({
            passReference: busPass.passReference,
            tripId,
            idempotencyKey: `concurrent-ride-${i}-${crypto.randomUUID()}`
          })
      )
    );

    const accepted = passScans.filter((r) => r.status === 200);
    const exhausted = passScans.filter((r) => r.status === 409);

    expect(accepted).toHaveLength(1);
    expect(exhausted).toHaveLength(4);
    expect(exhausted.every(r => r.body.code === 'DUPLICATE_BOARDING')).toBe(true);
    expect((await BusPass.findByPk(busPass.id)).remainingRides).toBe(1);
    // The second ride remains usable on another departure.
    const schedule = await Trip.findByPk(tripId);
    const nextTrip = await Trip.create({
      availableSeats: 0, operatorId: schedule.operatorId, routeId: schedule.routeId, busId: schedule.busId,
      inspectorUserId: inspectorId, departureTime: new Date(Date.now() + 130 * 3600000),
      arrivalTime: new Date(Date.now() + 132 * 3600000)
    });
    createdTripIds.push(nextTrip.id);
    await request(app).post('/api/v1/passes/validate').set('Authorization', 'Bearer ' + inspectorToken)
      .send({ passReference: busPass.passReference, tripId: nextTrip.id, idempotencyKey: crypto.randomUUID() }).expect(200);

    const finalPass = await BusPass.findByPk(busPass.id);
    expect(Number(finalPass.remainingRides)).toBe(0);
  });
});
