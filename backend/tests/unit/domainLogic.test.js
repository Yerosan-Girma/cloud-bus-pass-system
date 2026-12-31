import { jest } from '@jest/globals';
import crypto from 'node:crypto';
import { PricingService } from '../../src/services/pricing/pricing.service.js';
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
});
