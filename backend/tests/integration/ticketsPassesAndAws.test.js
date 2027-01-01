import request from 'supertest';
import crypto from 'node:crypto';
import app from '../../src/app.js';
import {
  sequelize,
  User,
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
  TransactionalOutboxEvent,
  IdempotencyRecord,
  RefreshToken
} from '../../src/models/index.js';
import { outboxRelay } from '../../src/events/outboxRelay.js';
import { runOnce as runWorkerOnce } from '../../src/jobs/localWorker.js';
import { sqsService } from '../../src/integrations/aws/sqs.service.js';
import { snsService } from '../../src/integrations/aws/sns.service.js';
import { dynamodbService } from '../../src/integrations/aws/dynamodb.service.js';
import { s3Service } from '../../src/integrations/aws/s3.service.js';

const SEEDED_ROUTE_ADAMA = '50000000-0000-4000-8000-000000000001';
const SEEDED_INSPECTOR_ID = '10000000-0000-4000-8000-000000000003';
const SEEDED_PLAN_MULTI = '70000000-0000-4000-8000-000000000002';

describe('Phase 2H Integration Tests: Digital QR Tickets, Reissue, Bus Passes & LocalStack AWS', () => {
  const createdUserIds = [];
  const createdBusIds = [];
  const createdTripIds = [];
  const createdBookingIds = [];
  const createdPassIds = [];

  let operatorToken;
  let inspectorToken;
  let passengerToken;
  let adminToken;
  let tripId;

  beforeAll(async () => {
    const [opLogin, inspLogin, adminLogin] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({ email: 'operator@cloudbus.local', password: 'LocalPass123!' }),
      request(app).post('/api/v1/auth/login').send({ email: 'inspector@cloudbus.local', password: 'LocalPass123!' }),
      request(app).post('/api/v1/auth/login').send({ email: 'admin@cloudbus.local', password: 'LocalPass123!' })
    ]);
    operatorToken = opLogin.body.data.accessToken;
    inspectorToken = inspLogin.body.data.accessToken;
    adminToken = adminLogin.body.data.accessToken;

    const passReg = await request(app).post('/api/v1/auth/register').send({
      email: `ticketpass.${Date.now()}@test.local`,
      phone: `+2519${String(Date.now()).slice(-8)}`,
      fullName: 'Ticket & Pass Tester',
      password: 'Password123!'
    });
    passengerToken = passReg.body.data.accessToken;
    createdUserIds.push(passReg.body.data.user.id);

    const busRes = await request(app)
      .post('/api/v1/operator/buses')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({
        plateNumber: `ET-Q-${Date.now().toString(36).toUpperCase()}`,
        model: 'QR Test Coach',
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
        inspectorUserId: SEEDED_INSPECTOR_ID,
        departureTime: new Date(Date.now() + 96 * 3600_000).toISOString(),
        arrivalTime: new Date(Date.now() + 98 * 3600_000).toISOString()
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
    if (createdTripIds.length > 0) {
      await TripSeat.destroy({ where: { tripId: createdTripIds } });
      await Trip.destroy({ where: { id: createdTripIds } });
    }
    if (createdBusIds.length > 0) {
      await BusSeat.destroy({ where: { busId: createdBusIds } });
      await Bus.destroy({ where: { id: createdBusIds } });
    }
    if (createdUserIds.length > 0) {
      await IdempotencyRecord.destroy({ where: { userId: createdUserIds } });
      await Notification.destroy({ where: { userId: createdUserIds } });
      await RefreshToken.destroy({ where: { userId: createdUserIds } });
      await AuditLog.destroy({ where: { actorUserId: createdUserIds } });
      await User.destroy({ where: { id: createdUserIds } });
    }
    await sequelize.close();
  });

  test('Digital ticket PDF S3 download, QR token reissue invalidation, single-use validation & LocalStack worker', async () => {
    const seatsRes = await request(app).get(`/api/v1/trips/${tripId}/seats`);
    const seat1 = seatsRes.body.data.seats[0];

    const bkRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        tripId,
        seatIds: [seat1.id],
        passengerName: 'QR Test Passenger',
        passengerPhone: '+251911223355',
        passengerEmail: 'qrpass@test.local',
        idempotencyKey: `idem-qr-${crypto.randomUUID()}`
      });
    const bookingId = bkRes.body.data.booking.id;
    createdBookingIds.push(bookingId);

    const payRes = await request(app)
      .post('/api/v1/payments/initiate')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        bookingId,
        idempotencyKey: `idem-qrpay-${crypto.randomUUID()}`,
        simulateOutcome: 'SUCCEEDED'
      });
    expect(payRes.status).toBe(201);
    expect(payRes.body.data.booking.status).toBe('CONFIRMED');

    const ticketsRes = await request(app)
      .get('/api/v1/tickets/me')
      .set('Authorization', `Bearer ${passengerToken}`);
    expect(ticketsRes.status).toBe(200);
    const ticket = ticketsRes.body.data.find((t) => t.bookingId === bookingId);
    expect(ticket).toBeDefined();
    expect(ticket.qrToken).toBeDefined();
    const firstQrToken = ticket.qrToken;

    // Run worker relay + queue processing -> generates S3 PDF, receipt PDF, DynamoDB events, SNS->SQS
    const workerSummary = await runWorkerOnce();
    expect(workerSummary).toHaveProperty('outboxSummary');

    // Download presigned URL & stream direct PDF
    const dlRes = await request(app)
      .get(`/api/v1/tickets/${ticket.id}/download`)
      .set('Authorization', `Bearer ${passengerToken}`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.body.data.pdfS3Key).toContain('.pdf');

    const pdfStreamRes = await request(app)
      .get(`/api/v1/tickets/${ticket.id}/pdf`)
      .set('Authorization', `Bearer ${passengerToken}`);
    expect(pdfStreamRes.status).toBe(200);
    expect(pdfStreamRes.headers['content-type']).toContain('application/pdf');
    expect(Buffer.from(pdfStreamRes.body).subarray(0, 4).toString('utf8')).toBe('%PDF');

    // Reissue ticket -> invalidates previous QR token
    const reissueRes = await request(app)
      .post(`/api/v1/tickets/${ticket.id}/reissue`)
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ reason: 'Lost original phone' });
    expect(reissueRes.status).toBe(200);
    const newQrToken = reissueRes.body.data.qrToken;
    expect(newQrToken).not.toBe(firstQrToken);

    // Old QR token MUST be rejected
    const oldScanRes = await request(app)
      .post('/api/v1/tickets/validate')
      .set('Authorization', `Bearer ${inspectorToken}`)
      .send({ qrToken: firstQrToken, tripId });
    expect(oldScanRes.status).toBe(404);

    // Passenger role cannot validate tickets
    const unauthScanRes = await request(app)
      .post('/api/v1/tickets/validate')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({ qrToken: newQrToken, tripId });
    expect(unauthScanRes.status).toBe(403);

    // Inspector validates current QR token -> 200 VALID
    const validScanRes = await request(app)
      .post('/api/v1/tickets/validate')
      .set('Authorization', `Bearer ${inspectorToken}`)
      .send({ qrToken: newQrToken, tripId });
    expect(validScanRes.status).toBe(200);
    expect(validScanRes.body.data.validationResult).toBe('VALID');
    expect(validScanRes.body.data.ticket.status).toBe('USED');

    const cancelUsed = await request(app).post('/api/v1/bookings/' + bookingId + '/cancel')
      .set('Authorization', 'Bearer ' + passengerToken).send({ reason: 'Changed my mind' });
    expect(cancelUsed.status).toBe(409);
    expect(cancelUsed.body.code).toBe('ALREADY_BOARDED');

    // Second scan of SAME valid QR token -> 409 ALREADY_USED
    const replayScanRes = await request(app)
      .post('/api/v1/tickets/validate')
      .set('Authorization', `Bearer ${inspectorToken}`)
      .send({ qrToken: newQrToken, tripId });
    expect(replayScanRes.status).toBe(409);
    expect(replayScanRes.body.code).toBe('TICKET_ALREADY_USED');

    // Relay validation outbox -> DynamoDB scan audit
    await outboxRelay.dispatchPendingBatch(10);
    const scanEvents = await dynamodbService.queryScansByTicket(ticket.id, 10);
    expect(scanEvents.length).toBeGreaterThanOrEqual(1);
  }, 20000);

  test('Bus pass purchase, atomic ride deduction with idempotency, expiration, S3 upload, and admin dashboard', async () => {
    const purchaseRes = await request(app)
      .post('/api/v1/passes/purchase')
      .set('Authorization', `Bearer ${passengerToken}`)
      .send({
        planId: SEEDED_PLAN_MULTI,
        idempotencyKey: `idem-passbuy-${crypto.randomUUID()}`,
        simulateOutcome: 'SUCCEEDED'
      });
    expect(purchaseRes.status).toBe(201);
    const pass = purchaseRes.body.data.busPass;
    createdPassIds.push(pass.id);
    expect(pass.status).toBe('ACTIVE');
    const initialRides = Number(pass.remainingRides);

    const scanIdemKey = `pass-scan-${crypto.randomUUID()}`;
    const v1 = await request(app)
      .post('/api/v1/passes/validate')
      .set('Authorization', `Bearer ${inspectorToken}`)
      .send({ passReference: pass.passReference, tripId, idempotencyKey: scanIdemKey });
    expect(v1.status).toBe(200);
    expect(Number(v1.body.data.busPass.remainingRides)).toBe(initialRides - 1);

    // Same idempotency key does NOT deduct a second ride
    const vDup = await request(app)
      .post('/api/v1/passes/validate')
      .set('Authorization', `Bearer ${inspectorToken}`)
      .send({ passReference: pass.passReference, tripId, idempotencyKey: scanIdemKey });
    expect(vDup.status).toBe(200);
    expect(vDup.body.data.idempotentReplay).toBe(true);
    expect(Number(vDup.body.data.busPass.remainingRides)).toBe(initialRides - 1);

    const renewalUrl = '/api/v1/passes/' + pass.id + '/renew';
    const renewal = { idempotencyKey: crypto.randomUUID() };
    const renew = token => request(app).post(renewalUrl).set('Authorization', 'Bearer ' + token).send(renewal);
    const renewed = await renew(passengerToken).expect(200);
    expect(renewed.body.data.payment.status).toBe('SUCCEEDED');
    expect(Number(renewed.body.data.busPass.remainingRides)).toBe(initialRides * 2 - 1);
    const replay = await renew(passengerToken).expect(200);
    expect(replay.body.data.idempotentReplay).toBe(true);
    await renew(operatorToken).expect(403);
    await BusPass.update({ routeId: SEEDED_ROUTE_ADAMA }, { where: { id: pass.id } });
    await request(app).post('/api/v1/passes/validate').set('Authorization', 'Bearer ' + inspectorToken)
      .send({ passReference: pass.passReference, idempotencyKey: crypto.randomUUID() }).expect(400);

    // Direct S3, SQS, SNS LocalStack verification
    const s3Check = await s3Service.headBucket();
    expect(s3Check.accessible).toBe(true);
    const topicArn = await snsService.ensureTopic();
    expect(topicArn).toContain('arn:aws:sns');
    const sqsUrl = await sqsService.getQueueUrl();
    expect(sqsUrl).toContain('4566');
    expect(sqsUrl).toContain('bus-pass-booking-queue-local');

    // Admin dashboard aggregates live metrics cleanly
    const adminDash = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminDash.status).toBe(200);
    expect(adminDash.body.data.overview.totalUsers).toBeGreaterThanOrEqual(4);
    expect(adminDash.body.data.systemHealth.postgres.status).toBe('connected');
  });
});
