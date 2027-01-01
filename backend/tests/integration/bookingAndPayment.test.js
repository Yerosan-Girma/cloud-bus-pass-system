import request from 'supertest';
import crypto from 'node:crypto';
import app from '../../src/app.js';
import {
  sequelize,
  User,
  BusOperator,
  OperatorStaff,
  Bus,
  BusSeat,
  Station,
  Route,
  FareRule,
  FareVersion,
  Trip,
  TripSeat,
  Booking,
  BookingSeat,
  Payment,
  Ticket,
  TicketValidation,
  Refund,
  Notification,
  AuditLog,
  TransactionalOutboxEvent,
  IdempotencyRecord,
  RefreshToken
} from '../../src/models/index.js';
import { signMockWebhookPayload } from '../../src/integrations/payment/mockPayment.provider.js';
import { bookingService } from '../../src/services/booking/booking.service.js';

const SEEDED_IDS = {
  routeAddisAdama: '50000000-0000-4000-8000-000000000001'
};

describe('Phase 2H Integration Tests: Operator Scheduling, Bookings, Pricing Snapshots & Webhooks', () => {
  const createdUserIds = [];
  const createdTripIds = [];
  const createdBusIds = [];
  const createdBookingIds = [];
  let adminToken;
  let operatorToken;
  let passengerToken;
  let testBusId;
  let testTripId;

  beforeAll(async () => {
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD
    });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.data.accessToken;

    const tag = `${Date.now()}.${Math.random().toString(36).slice(2, 6)}`;
    const opPass = 'BpOpPass#1';
    const inspPass = 'BpInspPass#1';

    const opCreate = await request(app)
      .post('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: `bp.op.${tag}@test.local`,
        fullName: 'BP Test Operator',
        role: 'OPERATOR',
        password: opPass,
        operatorId: '20000000-0000-4000-8000-000000000001'
      });
    expect(opCreate.status).toBe(201);
    createdUserIds.push(opCreate.body.data.user.id);

    const inspCreate = await request(app)
      .post('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: `bp.insp.${tag}@test.local`,
        fullName: 'BP Test Inspector',
        role: 'INSPECTOR',
        password: inspPass,
        operatorId: '20000000-0000-4000-8000-000000000001'
      });
    expect(inspCreate.status).toBe(201);
    const inspectorId = inspCreate.body.data.user.id;
    createdUserIds.push(inspectorId);

    const opLogin = await request(app).post('/api/v1/auth/login').send({
      email: opCreate.body.data.user.email,
      password: opPass
    });
    operatorToken = opLogin.body.data.accessToken;

    const passReg = await request(app).post('/api/v1/auth/register').send({
      email: `booktest.${Date.now()}@test.local`,
      phone: `+2519${String(Date.now()).slice(-8)}`,
      fullName: 'Booking Integration Passenger',
      password: 'Password123!'
    });
    passengerToken = passReg.body.data.accessToken;
    createdUserIds.push(passReg.body.data.user.id);

    const busRes = await request(app)
      .post('/api/v1/operator/buses')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        plateNumber: `ET-T-${Date.now().toString(36).toUpperCase()}`,
        model: 'Yutong Integration Test',
        seatLayoutType: 'STANDARD_2X2',
        totalSeats: 8
      });
    expect(busRes.status).toBe(201);
    testBusId = busRes.body.data.bus.id;
    createdBusIds.push(testBusId);

    const dep = new Date(Date.now() + 72 * 3600_000);
    const arr = new Date(Date.now() + 74 * 3600_000);

    const tripRes = await request(app)
      .post('/api/v1/operator/trips')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        routeId: SEEDED_IDS.routeAddisAdama,
        busId: testBusId,
        inspectorUserId: inspectorId,
        departureTime: dep.toISOString(),
        arrivalTime: arr.toISOString()
      });
    expect(tripRes.status).toBe(201);
    testTripId = tripRes.body.data.trip.id;
    createdTripIds.push(testTripId);
  });

  afterAll(async () => {
    if (createdBookingIds.length > 0) {
      await TicketValidation.destroy({ where: { tripId: createdTripIds } });
      await Ticket.destroy({ where: { bookingId: createdBookingIds } });
      await Refund.destroy({ where: { bookingId: createdBookingIds } });
      await Payment.destroy({ where: { bookingId: createdBookingIds } });
      await BookingSeat.destroy({ where: { bookingId: createdBookingIds } });
      await Booking.destroy({ where: { id: createdBookingIds } });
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
      const createdFareVersions = await FareVersion.findAll({
        where: { createdBy: createdUserIds },
        attributes: ['id', 'fareRuleId'],
        raw: true
      });
      await FareVersion.destroy({ where: { createdBy: createdUserIds } });
      for (const fareRuleId of [...new Set(createdFareVersions.map((fv) => fv.fareRuleId))]) {
        const latest = await FareVersion.findOne({
          where: { fareRuleId },
          order: [['versionNumber', 'DESC']]
        });
        if (latest && latest.effectiveTo !== null) {
          await latest.update({ effectiveTo: null });
        }
      }
      await sequelize.models.SupportTicket.destroy({ where: { userId: createdUserIds } });
      await OperatorStaff.destroy({ where: { userId: createdUserIds } });
      await IdempotencyRecord.destroy({ where: { userId: createdUserIds } });
      await Notification.destroy({ where: { userId: createdUserIds } });
      await RefreshToken.destroy({ where: { userId: createdUserIds } });
      await AuditLog.destroy({ where: { actorUserId: createdUserIds } });
      await User.destroy({ where: { id: createdUserIds } });
    }
    await sequelize.close();
  });

  test('Maintenance is blocked while the bus has an active trip', async () => {
    const res = await request(app).patch('/api/v1/operator/buses/' + testBusId)
      .set('Authorization', 'Bearer ' + operatorToken).send({ status: 'MAINTENANCE' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('BUS_HAS_ACTIVE_TRIPS');
  });

  test('Only administrators can publish or clear a public notice', async () => {
    const url = '/api/v1/admin/notice';
    const original = (await request(app).get('/api/v1/notice')).body.data.message;
    const update = (token, message) => request(app).put(url)
      .set('Authorization', 'Bearer ' + token).send({ message });
    await update(passengerToken, 'test').expect(403);
    try {
      await update(adminToken, 'Schedule change').expect(200);
      expect((await request(app).get('/api/v1/notice')).body.data.message).toBe('Schedule change');
    } finally {
      await update(adminToken, original).expect(200);
    }
  });

  test('Operator cannot schedule overlapping trips for same bus and Passenger cannot access operator endpoints', async () => {
    const dep = new Date(Date.now() + 72.5 * 3600_000);
    const arr = new Date(Date.now() + 73.5 * 3600_000);

    const overlapRes = await request(app)
      .post('/api/v1/operator/trips')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        routeId: SEEDED_IDS.routeAddisAdama,
        busId: testBusId,
        departureTime: dep.toISOString(),
        arrivalTime: arr.toISOString()
      });
    expect(overlapRes.status).toBe(409);
    expect(overlapRes.body.code).toBe('TRIP_SCHEDULE_OVERLAP');

    const forbiddenRes = await request(app)
      .get('/api/v1/operator/buses')
      .set('Authorization', `Bearer ${passengerToken}`);
    expect(forbiddenRes.status).toBe(403);
  });

  test('Booking uses server pricing snapshot, preserves price across fare updates, verifies webhook HMAC & idempotency', async () => {
    const seatsRes = await request(app).get(`/api/v1/trips/${testTripId}/seats`);
    expect(seatsRes.status).toBe(200);
    const availableSeats = seatsRes.body.data.seats.filter((s) => s.status === 'AVAILABLE');
    expect(availableSeats.length).toBeGreaterThanOrEqual(2);

    const pickedSeatIds = [availableSeats[0].id, availableSeats[1].id];
    const idemKey = `idem-bk-${crypto.randomUUID()}`;

    const bkRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        tripId: testTripId,
        seatIds: pickedSeatIds,
        travelers: pickedSeatIds.map((seatId, i) => ({ seatId, name: 'Traveler ' + i, phone: '+251911223344' })),
        passengerName: 'Abebe Integration',
        passengerPhone: '+251911223344',
        passengerEmail: 'abebe@test.local',
        idempotencyKey: idemKey,
        clientSpoofedPrice: 1
      });
    expect(bkRes.status).toBe(201);
    const booking = bkRes.body.data.booking;
    createdBookingIds.push(booking.id);

    const expectedTotal = Number(booking.totalAmountMinor);
    expect(expectedTotal).toBeGreaterThan(100);
    expect(booking.status).toBe('PENDING_PAYMENT');

    // Replay with same idempotency key returns idempotently without double reserving
    const replayRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        tripId: testTripId,
        seatIds: pickedSeatIds,
        travelers: pickedSeatIds.map((seatId, i) => ({ seatId, name: 'Traveler ' + i, phone: '+251911223344' })),
        passengerName: 'Abebe Integration',
        passengerPhone: '+251911223344',
        passengerEmail: 'abebe@test.local',
        idempotencyKey: idemKey
      });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.data.idempotentReplay).toBe(true);
    expect(replayRes.body.data.booking.id).toBe(booking.id);

    // Initiate payment
    const payRes = await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        bookingId: booking.id,
        idempotencyKey: `idem-pay-${crypto.randomUUID()}`,
        simulateOutcome: 'PENDING'
      });
    expect(payRes.status).toBe(201);
    const payment = payRes.body.data.payment;
    expect(Number(payment.amountMinor)).toBe(expectedTotal);

    // Reject webhook with invalid HMAC signature
    const badSigRes = await request(app)
      .post('/api/v1/payments/webhook')
      .set('x-webhook-signature', 'bad-signature')
      .send({
        eventId: 'evt-bad-sig',
        paymentReference: payment.paymentReference,
        status: 'SUCCEEDED',
        amountMinor: expectedTotal,
        currency: payment.currency
      });
    expect(badSigRes.status).toBe(401);

    // Reject webhook with tampered amount
    const tamperPayload = JSON.stringify({
      eventId: 'evt-tamper',
      paymentReference: payment.paymentReference,
      status: 'SUCCEEDED',
      amountMinor: 1,
      currency: payment.currency
    });
    const tamperRes = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', signMockWebhookPayload(tamperPayload))
      .send(tamperPayload);
    expect(tamperRes.status).toBe(400);
    expect(tamperRes.body.code).toBe('PAYMENT_AMOUNT_MISMATCH');

    // Send genuine signed SUCCEEDED webhook
    const okPayload = JSON.stringify({
      eventId: 'evt-valid-1',
      paymentReference: payment.paymentReference,
      status: 'SUCCEEDED',
      amountMinor: expectedTotal,
      currency: payment.currency
    });
    const okRes = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', signMockWebhookPayload(okPayload))
      .send(okPayload);
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.booking.status).toBe('CONFIRMED');
    const names = (await Ticket.findAll({ where: { bookingId: booking.id } })).map(t => t.passengerName);
    expect(names.sort()).toEqual(['Traveler 0', 'Traveler 1']);
    for (const status of ['FAILED','PENDING']) {
      const stale = JSON.stringify({ ...JSON.parse(okPayload), status, eventId: crypto.randomUUID() });
      await request(app).post('/api/v1/payments/webhook').set('Content-Type','application/json')
        .set('x-webhook-signature', signMockWebhookPayload(stale)).send(stale).expect(200);
      expect((await Payment.findByPk(payment.id)).status).toBe('SUCCEEDED');
    }
    const history = await request(app).get('/api/v1/operator/trips/' + testTripId + '/bookings')
      .set('Authorization', 'Bearer ' + operatorToken).expect(200);
    expect(history.body.data.find(b => b.id === booking.id).payments[0].status).toBe('SUCCEEDED');
    expect(okRes.body.data.tickets).toHaveLength(2);

    // Send duplicate webhook -> idempotent, zero duplicate tickets
    const dupWhRes = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', signMockWebhookPayload(okPayload))
      .send(okPayload);
    expect(dupWhRes.status).toBe(200);
    expect(dupWhRes.body.data.duplicateIgnored).toBe(true);

    const ticketCount = await Ticket.count({ where: { bookingId: booking.id } });
    expect(ticketCount).toBe(2);

    const moves = pickedSeatIds.map((from,i) => ({ from, to: availableSeats[i + 2].id }));
    const exchange = () => request(app).post('/api/v1/bookings/' + booking.id + '/exchange')
      .set('Authorization', 'Bearer ' + passengerToken).send({ tripId: testTripId, moves });
    const previousTokens = (await Ticket.findAll({ where: { bookingId: booking.id } })).map(t => t.tokenId);
    await exchange().expect(200);
    await exchange().expect(409);
    const changedTickets = await Ticket.findAll({ where: { bookingId: booking.id } });
    expect(changedTickets.every(t => !previousTokens.includes(t.tokenId))).toBe(true);
    expect((await TripSeat.findByPk(moves[0].from)).status).toBe('AVAILABLE');
    expect((await TripSeat.findByPk(moves[0].to)).status).toBe('BOOKED');

    // Operator raises future fare price -> confirmed booking keeps original snapshot total
    await request(app)
      .post('/api/v1/operator/fares')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        routeId: SEEDED_IDS.routeAddisAdama,
        seatType: 'REGULAR',
        baseFareMinor: 35000,
        discountMinor: 0,
        serviceFeeMinor: 2000,
        currency: 'ETB'
      });

    // Restore original fare version for subsequent seed stability
    await request(app)
      .post('/api/v1/operator/fares')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        routeId: SEEDED_IDS.routeAddisAdama,
        seatType: 'REGULAR',
        baseFareMinor: 25000,
        discountMinor: 0,
        serviceFeeMinor: 1500,
        currency: 'ETB'
      });

    const reloadedBk = await request(app)
      .get(`/api/v1/bookings/${booking.id}`)
      .set('Authorization', `Bearer ${passengerToken}`);
    expect(Number(reloadedBk.body.data.booking.totalAmountMinor)).toBe(expectedTotal);
  });

  test('Expired holds commit seat release even when payment returns a conflict', async () => {
    const seat = await TripSeat.findOne({ where: { tripId: testTripId, status: 'AVAILABLE' } });
    const auth = 'Bearer ' + passengerToken;
    const res = await request(app).post('/api/v1/bookings').set('Authorization', auth).send({
      tripId: testTripId, seatIds: [seat.id], passengerName: 'Late Customer',
      passengerPhone: '+251911223345', passengerEmail: 'hold@test.local', idempotencyKey: crypto.randomUUID()
    }).expect(201);
    const { id } = res.body.data.booking;
    createdBookingIds.push(id);
    await Booking.update({ expiresAt: new Date(Date.now() - 5000) }, { where: { id } });
    await request(app).post('/api/v1/payments/initiate').set('Authorization', auth)
      .send({ bookingId: id, idempotencyKey: crypto.randomUUID() }).expect(409);
    expect((await seat.reload()).status).toBe('AVAILABLE');
    expect((await Booking.findByPk(id)).status).toBe('EXPIRED');
  });

  test('Support submissions, admin responses and passenger access', async () => {
    const info = { name: 'Test Passenger', email: 'test@example.org', category: 'Booking', subject: 'Travel help', message: 'Can I change seats?' };
    const auth = 'Bearer ' + passengerToken;
    await request(app).post('/api/v1/support').send({}).expect(400);
    const saved = await request(app).post('/api/v1/support').set('Authorization', auth).send(info).expect(201);
    const id = saved.body.data.id;
    try {
      await request(app).get('/api/v1/admin/support').set('Authorization', auth).expect(403);
      await request(app).post('/api/v1/admin/support/' + id + '/replies').set('Authorization', 'Bearer ' + adminToken)
        .send({ message: 'We can check availability.' }).expect(200);
      const inbox = await request(app).get('/api/v1/support/me').set('Authorization', auth).expect(200);
      expect(inbox.body.data.rows.find(row => row.id === id).replies).toHaveLength(1);
    } finally {
      await sequelize.models.SupportTicket.destroy({ where: { id } });
    }
  });

  test('Late payment after reservation expiry routes to safe refund reconciliation without double booking', async () => {
    const seatsRes = await request(app).get(`/api/v1/trips/${testTripId}/seats`);
    const seat3 = seatsRes.body.data.seats.find((s) => s.status === 'AVAILABLE');
    expect(seat3).toBeDefined();

    const bkRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        tripId: testTripId,
        seatIds: [seat3.id],
        passengerName: 'Late Payer',
        passengerPhone: '+251911223345',
        passengerEmail: 'late@test.local',
        idempotencyKey: `idem-late-${crypto.randomUUID()}`
      });
    expect(bkRes.status).toBe(201);
    const lateBooking = bkRes.body.data.booking;
    createdBookingIds.push(lateBooking.id);

    const payInit = await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        bookingId: lateBooking.id,
        idempotencyKey: `idem-late-pay-${crypto.randomUUID()}`,
        simulateOutcome: 'DELAYED'
      });
    expect(payInit.status).toBe(201);
    const payment = payInit.body.data.payment;

    // Simulate hold expiration & worker releasing seat before late webhook arrives
    await Booking.update(
      { expiresAt: new Date(Date.now() - 60_000) },
      { where: { id: lateBooking.id } }
    );
    await TripSeat.update(
      { reservedUntil: new Date(Date.now() - 60_000) },
      { where: { tripId: testTripId, reservedByBookingId: lateBooking.id } }
    );
    const expSummary = await bookingService.expireStaleReservations(20);
    expect(expSummary.expiredCount).toBeGreaterThanOrEqual(1);

    // Late webhook arrives -> must NOT confirm seats; must route to REFUND_PENDING + Refund record
    const latePayload = JSON.stringify({
      eventId: 'evt-late-1',
      paymentReference: payment.paymentReference,
      status: 'SUCCEEDED',
      amountMinor: Number(payment.amountMinor),
      currency: payment.currency
    });
    const lateWhRes = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', signMockWebhookPayload(latePayload))
      .send(latePayload);

    expect(lateWhRes.status).toBe(200);
    expect(lateWhRes.body.data.reconciledAction).toBe('LATE_PAYMENT_ROUTED_TO_REFUND');
    expect(lateWhRes.body.data.booking.status).toBe('REFUND_PENDING');
    expect(lateWhRes.body.data.refund.status).toBe('REQUESTED');

    // Admin processes the refund safely
    const adminRfdRes = await request(app)
      .post(`/api/v1/admin/refunds/${lateWhRes.body.data.refund.id}/process`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'APPROVE_AND_REFUND', note: 'Approved late payment reconciliation' });
    expect(adminRfdRes.status).toBe(200);
    expect(adminRfdRes.body.data.refund.status).toBe('COMPLETED');
  });

  test('Boarding changes preserve confirmed seats and a cancellation credits the passenger once', async () => {
    const path = '/api/v1/operator/trips/' + testTripId;
    const auth = 'Bearer ' + operatorToken;
    const booked = await Booking.findOne({ where: { tripId: testTripId, status: 'CONFIRMED' } });
    await request(app).patch(path).set('Authorization', auth).send({ status: 'BOARDING' }).expect(200);
    await request(app).patch(path).set('Authorization', auth).send({ status: 'SCHEDULED' }).expect(409);
    const cancel = () => request(app).post(path + '/cancel').set('Authorization', auth).send({ reason: 'Service suspended' });
    const results = await Promise.all([cancel(), cancel()]);
    expect(results.map(r => r.status).sort()).toEqual([200, 409]);
    const refunds = await Refund.findAll({ where: { bookingId: booked.id } });
    expect(refunds).toHaveLength(1);
    expect(refunds[0].requestedBy).toBe(booked.userId);
    expect(await BookingSeat.count({ where: { bookingId: booked.id, isActiveLock: true } })).toBe(0);
    expect(await Notification.count({ where: { userId: booked.userId, eventType: 'TRIP_CANCELLED', metadata: { bookingId: booked.id } } })).toBe(1);
  });
});
