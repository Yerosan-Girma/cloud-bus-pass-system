import { redactSensitive, redactFormat } from '../../src/config/logger.js';
import winston from 'winston';
import {
  sha256Hex,
  signAccessToken,
  verifyAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  parseExpiryToMs
} from '../../src/utils/tokens.js';
import { registerSchema } from '../../src/validators/auth.validator.js';

describe('Phase 2A Security & Token Utilities', () => {
  test('signAccessToken and verifyAccessToken reject refresh tokens as access tokens', () => {
    const access = signAccessToken({ id: 'u1', role: 'PASSENGER', status: 'ACTIVE' });
    const decoded = verifyAccessToken(access);
    expect(decoded.sub).toBe('u1');
    expect(decoded.role).toBe('PASSENGER');

    const refresh = signRefreshToken({ userId: 'u1', tokenId: 't1', familyId: 'f1' });
    expect(() => verifyAccessToken(refresh)).toThrow();
    expect(verifyRefreshToken(refresh).jti).toBe('t1');
  });

  test('parseExpiryToMs parses duration strings accurately', () => {
    expect(parseExpiryToMs('15m')).toBe(15 * 60 * 1000);
    expect(parseExpiryToMs('7d')).toBe(7 * 24 * 60 * 60 * 1000);
    expect(parseExpiryToMs('30s')).toBe(30 * 1000);
  });

  test('sha256Hex produces deterministic 64-char digest', () => {
    const digest = sha256Hex('sample-token');
    expect(digest).toHaveLength(64);
    expect(digest).toBe(sha256Hex('sample-token'));
  });

  test('redactSensitive masks passwords, tokens, and authorization headers recursively', () => {
    const redacted = redactSensitive({
      email: 'user@example.com',
      password: 'Secret123!',
      nested: {
        refreshToken: 'abc.def.ghi',
        authorization: 'Bearer xyz'
      }
    });
    expect(redacted.email).toBe('user@example.com');
    expect(redacted.password).toBe('[REDACTED]');
    expect(redacted.nested.refreshToken).toBe('[REDACTED]');
    expect(redacted.nested.authorization).toBe('[REDACTED]');
  });

  test('winston redactFormat preserves Symbol(level) for colorize formatter', () => {
    const levelSym = Symbol.for('level');
    const formatter = winston.format.combine(redactFormat(), winston.format.colorize());
    const output = formatter.transform({
      level: 'info',
      message: 'Login ok',
      password: 'Secret123!',
      [levelSym]: 'info'
    });
    expect(output.password).toBe('[REDACTED]');
    expect(output[levelSym]).toBe('info');
  });

  test('registerSchema enforces strong password complexity', () => {
    const weak = registerSchema.body.validate({
      email: 'test@example.com',
      fullName: 'Test User',
      password: 'weakpassword'
    });
    expect(weak.error).toBeDefined();

    const strong = registerSchema.body.validate({
      email: 'test@example.com',
      fullName: 'Test User',
      password: 'StrongPass123'
    });
    expect(strong.error).toBeUndefined();
  });
});
