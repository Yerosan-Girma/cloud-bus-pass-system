import { toMinorUnits, fromMinorUnits, formatCurrency } from '../../src/utils/currency.js';
import { signQrPayload, verifyQrPayload } from '../../src/utils/generateQR.js';
import { generateId } from '../../src/utils/generateId.js';
import { addMinutes, isExpired } from '../../src/utils/dateTime.js';

describe('Backend Core Utilities', () => {
  test('currency helpers convert ETB amounts cleanly in minor units', () => {
    expect(toMinorUnits(125.5, 'ETB')).toBe(12550);
    expect(fromMinorUnits(12550, 'ETB')).toBe(125.5);
    expect(formatCurrency(12550, 'ETB')).toBe('ETB 125.50');
  });

  test('HMAC QR signing and verification prevents tampering', () => {
    const secret = 'unit_test_qr_secret';
    const token = signQrPayload({ ticketId: 'tkt_123', seat: 'A1' }, secret);

    const valid = verifyQrPayload(token, secret);
    expect(valid.valid).toBe(true);
    expect(valid.payload.ticketId).toBe('tkt_123');

    const tampered = verifyQrPayload(`${token}x`, secret);
    expect(tampered.valid).toBe(false);
  });

  test('generateId attaches requested prefix', () => {
    const id = generateId('bkg');
    expect(id.startsWith('bkg_')).toBe(true);
    expect(id.length).toBeGreaterThan(10);
  });

  test('dateTime expiration check detects expired timestamps', () => {
    const base = new Date('2026-01-01T10:00:00.000Z');
    const expires = addMinutes(base, 15);
    expect(isExpired(expires, new Date('2026-01-01T10:10:00.000Z'))).toBe(false);
    expect(isExpired(expires, new Date('2026-01-01T10:16:00.000Z'))).toBe(true);
  });
});
