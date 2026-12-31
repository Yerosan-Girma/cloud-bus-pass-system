import rateLimit from 'express-rate-limit';
import { env } from '../config/environment.js';

export function createLoginRateLimiter({ maxAttempts = 10, windowMs = 15 * 60 * 1000 } = {}) {
  return rateLimit({
    windowMs,
    max: maxAttempts,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => env.isTest && req.headers['x-test-rate-limit'] !== 'enforce',
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many authentication attempts. Please try again later.',
        timestamp: new Date().toISOString()
      });
    }
  });
}

export const loginRateLimiter = createLoginRateLimiter({
  maxAttempts: Number(process.env.LOGIN_RATE_LIMIT_MAX || 10),
  windowMs: 15 * 60 * 1000
});

export const authActionRateLimiter = createLoginRateLimiter({
  maxAttempts: Number(process.env.AUTH_RATE_LIMIT_MAX || 20),
  windowMs: 15 * 60 * 1000
});
