import { jest } from '@jest/globals';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PricingService } from '../../src/services/pricing/pricing.service.js';
import { TripService } from '../../src/services/trip/trip.service.js';
import { handler as notificationHandler } from '../../../lambdas/notification-worker/index.js';
import { handler as eventProcessorHandler } from '../../../lambdas/event-processor/index.js';
import { handler as expirationHandler } from '../../../lambdas/booking-expiration/index.js';
import { handler as receiptHandler } from '../../../lambdas/receipt-generator/index.js';

const UNIT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ENV_FILE_URL = new URL('../../src/config/environment.js', import.meta.url).href;
import {
  canTransitionBooking,
  assertValidBookingTransition
} from '../../src/services/booking/bookingStateMachine.js';
import { signQrPayload, verifyQrPayload } from '../../src/utils/generateQR.js';
import { MockPaymentProvider, signMockWebhookPayload } from '../../src/integrations/payment/mockPayment.provider.js';
import { toMinorUnits, fromMinorUnits, formatCurrency } from '../../src/utils/currency.js';
import { BOOKING_STATUS } from '../../src/constants/index.js';

describe('Phase 2H Unit Tests: Pricing, State Machine, QR Security, Payment & Currency', () => {
  test('currency helpers convert cleanly without float drift', () => {
    expect(toMinorUnits(265, 'ETB')).toBe(26500);
    expect(toMinorUnits('19.99', 'ETB')).toBe(1999);
    expect(fromMinorUnits(26500, 'ETB')).toBe(265);
    expect(formatCurrency(26500, 'ETB')).toBe('ETB 265.00');
  });

  test('PricingService calculates authoritative minor-unit fare and falls back VIP -> REGULAR when needed', async () => {
    const fakeFareRepo = {
      getActiveVersionForRouteSeat: jest.fn(async (_routeId, seatType) => {
        if (seatType === 'REGULAR') {
          return {
            id: 'fv-reg-1',
            versionNumber: 2,
            baseFareMinor: 25000,
            discountMinor: 1000,
            serviceFeeMinor: 1500,
            finalFareMinor: 25500,
            currency: 'ETB'
          };
        }
        return null;
      })
    };

    const pricing = new PricingService({ fares: fakeFareRepo, auditLogs: { record: jest.fn() } });
    const result = await pricing.calculateTripFare({
      routeId: 'route-1',
      tripSeats: [
        { id: 's1', seatNumber: '1A', seatType: 'REGULAR' },
        { id: 's2', seatNumber: '1B', seatType: 'VIP' }
      ]
    });

    expect(result.totalAmountMinor).toBe(51000);
    expect(result.baseAmountMinor).toBe(50000);
    expect(result.discountAmountMinor).toBe(2000);
    expect(result.serviceFeeAmountMinor).toBe(3000);
    expect(result.currency).toBe('ETB');
    expect(result.fareSnapshot.seats).toHaveLength(2);
  });

  test('PricingService rejects corrupted or negative fare integrity rules', async () => {
    const badFareRepo = {
      getActiveVersionForRouteSeat: jest.fn().mockResolvedValue({
        id: 'fv-bad',
        versionNumber: 1,
        baseFareMinor: 1000,
        discountMinor: 0,
        serviceFeeMinor: 500,
        finalFareMinor: 9999,
        currency: 'ETB'
      })
    };
    const pricing = new PricingService({ fares: badFareRepo, auditLogs: { record: jest.fn() } });

    await expect(
      pricing.calculateTripFare({
        routeId: 'route-1',
        tripSeats: [{ id: 's1', seatNumber: '1A', seatType: 'REGULAR' }]
      })
    ).rejects.toThrow(/Invalid stored fare rule integrity/i);
  });

  test('BookingStateMachine enforces valid transitions and blocks illegal ones', () => {
    expect(canTransitionBooking(BOOKING_STATUS.PENDING_PAYMENT, BOOKING_STATUS.CONFIRMED)).toBe(true);
    expect(canTransitionBooking(BOOKING_STATUS.PENDING_PAYMENT, BOOKING_STATUS.EXPIRED)).toBe(true);
    expect(canTransitionBooking(BOOKING_STATUS.EXPIRED, BOOKING_STATUS.REFUND_PENDING)).toBe(true);
    expect(canTransitionBooking(BOOKING_STATUS.REFUND_PENDING, BOOKING_STATUS.REFUNDED)).toBe(true);
    expect(canTransitionBooking(BOOKING_STATUS.EXPIRED, BOOKING_STATUS.CONFIRMED)).toBe(false);
    expect(canTransitionBooking(BOOKING_STATUS.REFUNDED, BOOKING_STATUS.CONFIRMED)).toBe(false);

    expect(() =>
      assertValidBookingTransition(BOOKING_STATUS.CANCELLED, BOOKING_STATUS.CONFIRMED)
    ).toThrow(/Invalid booking state transition/i);
  });

  test('QR signing verifies valid tokens without PII and detects tampering', () => {
    const secret = 'test-qr-secret-key';
    const token = signQrPayload({ typ: 'TICKET', tid: 'tok-123', ref: 'tkt_abc' }, secret);
    const decoded = verifyQrPayload(token, secret);

    expect(decoded.valid).toBe(true);
    expect(decoded.payload).toEqual({ typ: 'TICKET', tid: 'tok-123', ref: 'tkt_abc' });

    const [encoded, sig] = token.split('.');
    const tamperedEncoded = Buffer.from(JSON.stringify({ typ: 'TICKET', tid: 'tok-999' })).toString('base64url');
    expect(verifyQrPayload(`${tamperedEncoded}.${sig}`, secret).valid).toBe(false);
    expect(verifyQrPayload(`${encoded}.invalidSig`, secret).valid).toBe(false);
  });

  test('MockPaymentProvider signs and verifies webhooks securely with HMAC-SHA256', () => {
    const secret = crypto.randomBytes(16).toString('hex');
    const provider = new MockPaymentProvider({ webhookSecret: secret });
    const payload = { paymentReference: 'pay_1', status: 'SUCCEEDED', amountMinor: 26500, currency: 'ETB' };
    const rawBody = JSON.stringify(payload);
    const sig = signMockWebhookPayload(rawBody, secret);

    expect(provider.verifyWebhookSignature({ rawBody, payload, signature: sig })).toBe(true);
    expect(provider.verifyWebhookSignature({ rawBody, payload, signature: 'tampered' })).toBe(false);
  });

  test('TripService rejects identical origin and destination cities cleanly', async () => {
    const tripSvc = new TripService({ trips: { searchPublic: jest.fn() } });
    await expect(
      tripSvc.searchTrips({ origin: 'Addis Ababa', destination: ' addis ababa ' })
    ).rejects.toThrow(/Departure and destination locations must differ/i);
  });

  test('Production configuration guardrails block mock payments, LocalStack endpoints, and dev test keys', () => {
    const baseProdEnv = {
      ...process.env,
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'prod-access-secret-at-least-32-characters-long-1',
      JWT_REFRESH_SECRET: 'prod-refresh-secret-at-least-32-characters-long-1',
      QR_SIGNING_SECRET: 'prod-qr-signing-secret-at-least-32-characters-1',
      DATABASE_URL: 'postgresql://appuser:StrongProdPass99@rds.example.com:5432/ticket',
      DIRECT_DATABASE_URL: '',
      DB_PASSWORD: '',
      PAYMENT_PROVIDER: 'chapa',
      CHAPA_SECRET_KEY: 'CHASECK_TEST-valid-placeholder',
      CHAPA_WEBHOOK_SECRET: 'whsec_prod_secret_at_least_32_characters_long',
      AWS_ACCESS_KEY_ID: 'AKIAEXAMPLENOTDEV',
      AWS_SECRET_ACCESS_KEY: 'prodSecretAccessKeyValue12345',
      AWS_ENDPOINT_URL: '',
      EMAIL_PROVIDER: 'disabled',
      SES_FROM_EMAIL: '',
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD: 'StrongProdAdminPassword123!'
    };

    const mockPayRun = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', `import(${JSON.stringify(ENV_FILE_URL)}).catch(e => { console.error(e.message); process.exit(1); });`],
      { env: { ...baseProdEnv, PAYMENT_PROVIDER: 'mock' }, encoding: 'utf8', cwd: path.resolve(UNIT_DIR, '../..') }
    );
    expect(mockPayRun.status).toBe(1);
    expect(mockPayRun.stderr).toContain('PAYMENT_PROVIDER=mock is forbidden in production');

    const localStackRun = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', `import(${JSON.stringify(ENV_FILE_URL)}).catch(e => { console.error(e.message); process.exit(1); });`],
      {
        env: { ...baseProdEnv, PAYMENT_PROVIDER: 'chapa', AWS_ENDPOINT_URL: 'http://localhost:4566' },
        encoding: 'utf8',
        cwd: path.resolve(UNIT_DIR, '../..')
      }
    );
    expect(localStackRun.status).toBe(1);
    expect(localStackRun.stderr).toContain('LocalStack AWS_ENDPOINT_URL is forbidden in production');

    const sesMissingRun = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', `import(${JSON.stringify(ENV_FILE_URL)}).catch(e => { console.error(e.message); process.exit(1); });`],
      {
        env: { ...baseProdEnv, PAYMENT_PROVIDER: 'chapa', EMAIL_PROVIDER: 'ses', SES_FROM_EMAIL: '' },
        encoding: 'utf8',
        cwd: path.resolve(UNIT_DIR, '../..')
      }
    );
    expect(sesMissingRun.status).toBe(1);
    expect(sesMissingRun.stderr).toContain('SES_FROM_EMAIL must be set');

    const directUrlOkRun = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import(${JSON.stringify(ENV_FILE_URL)}).then(({env}) => console.log(JSON.stringify({d:env.directDatabaseUrl,p:env.databaseUrl})))`
      ],
      {
        env: {
          ...baseProdEnv,
          PAYMENT_PROVIDER: 'chapa',
          DIRECT_DATABASE_URL: 'postgresql://direct:StrongProdPass99@direct.example.com:5432/ticket?sslmode=require'
        },
        encoding: 'utf8',
        cwd: path.resolve(UNIT_DIR, '../..')
      }
    );
    expect(directUrlOkRun.status).toBe(0);
    expect(JSON.parse(directUrlOkRun.stdout).d).toContain('direct.example.com');
  });

  test('Lambda handlers handle API Gateway events, malformed SNS messages, receipt & expiration safely', async () => {
    const apiRes = await eventProcessorHandler({ httpMethod: 'GET', path: '/health' });
    expect(apiRes.statusCode).toBe(200);
    expect(JSON.parse(apiRes.body).status).toBe('ok');

    const badSnsRes = await notificationHandler({
      Records: [{ messageId: 'm1', body: JSON.stringify({ Message: 'non-json-sns-ping' }) }]
    });
    expect(badSnsRes.statusCode).toBe(200);

    const expRes = await expirationHandler(
      { source: 'aws.events' },
      { expireReservationsFn: async () => ({ expiredCount: 2, updatedTrips: 1 }) }
    );
    expect(JSON.parse(expRes.body).summary).toEqual({ expiredCount: 2, updatedTrips: 1 });

    const recRes = await receiptHandler(
      { Records: [{ body: JSON.stringify({ payload: { paymentId: 'pay_1' } }) }] },
      { generateReceiptFn: async (id) => ({ receiptS3Key: `receipts/u/${id}.pdf` }) }
    );
    expect(JSON.parse(recRes.body).processed[0].receiptS3Key).toBe('receipts/u/pay_1.pdf');
  });
});
