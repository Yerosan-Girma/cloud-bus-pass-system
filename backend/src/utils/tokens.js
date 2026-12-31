import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/environment.js';

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function generateOpaqueToken(byteLength = 32) {
  return crypto.randomBytes(byteLength).toString('hex');
}

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      status: user.status,
      tokenType: 'access'
    },
    env.jwt.accessSecret,
    { expiresIn: env.jwt.accessExpiry }
  );
}

export function verifyAccessToken(token) {
  const decoded = jwt.verify(token, env.jwt.accessSecret);
  if (decoded.tokenType !== 'access') {
    throw new Error('Invalid token type');
  }
  return decoded;
}

export function signRefreshToken({ userId, tokenId, familyId }) {
  return jwt.sign(
    {
      sub: userId,
      jti: tokenId,
      familyId,
      tokenType: 'refresh'
    },
    env.jwt.refreshSecret,
    { expiresIn: env.jwt.refreshExpiry }
  );
}

export function verifyRefreshToken(token) {
  const decoded = jwt.verify(token, env.jwt.refreshSecret);
  if (decoded.tokenType !== 'refresh' || !decoded.jti || !decoded.familyId) {
    throw new Error('Invalid refresh token payload');
  }
  return decoded;
}

export function parseExpiryToMs(expiryStr = '7d') {
  const match = String(expiryStr).trim().match(/^(\d+)([smhd])$/i);
  if (!match) {
    return 7 * 24 * 60 * 60 * 1000;
  }
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000
  };
  return amount * multipliers[unit];
}
