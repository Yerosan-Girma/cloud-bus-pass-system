import crypto from 'node:crypto';
import { ApiError } from '../utils/ApiError.js';
import { HTTP_STATUS } from '../constants/index.js';
import { env } from '../config/environment.js';

export const REFRESH_COOKIE_NAME = 'refreshToken';
export const CSRF_COOKIE_NAME = 'csrfToken';

function safeEquals(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Protects cookie-authenticated auth endpoints against CSRF using double-submit cookie verification
 * plus Origin verification when an Origin header is present.
 */
export function verifyCsrfForCookieAuth(req, _res, next) {
  const hasCookieToken = Boolean(req.cookies?.[REFRESH_COOKIE_NAME]);
  if (!hasCookieToken) {
    return next();
  }

  const origin = req.headers.origin;
  if (origin && !env.corsOrigins.includes(origin)) {
    return next(
      new ApiError(HTTP_STATUS.FORBIDDEN, 'Invalid request origin for cookie session', {
        code: 'CSRF_ORIGIN_MISMATCH'
      })
    );
  }

  const cookieCsrf = req.cookies?.[CSRF_COOKIE_NAME];
  const headerCsrf = req.headers['x-csrf-token'];

  if (!safeEquals(cookieCsrf, headerCsrf)) {
    return next(
      new ApiError(HTTP_STATUS.FORBIDDEN, 'Missing or invalid CSRF token', {
        code: 'CSRF_TOKEN_INVALID'
      })
    );
  }

  return next();
}
