import winston from 'winston';
import { env } from './environment.js';

const { combine, timestamp, errors, json, colorize, printf } = winston.format;

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'newpassword',
  'currentpassword',
  'accesstoken',
  'refreshtoken',
  'token',
  'resettoken',
  'authorization',
  'cookie',
  'secret',
  'jwtaccesssecret',
  'jwtrefreshsecret'
]);

export function redactSensitive(value, depth = 0) {
  if (depth > 5 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }
  if (value instanceof Date || value instanceof Error || Buffer.isBuffer(value)) {
    return value;
  }
  if (typeof value === 'object') {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        clean[key] = '[REDACTED]';
      } else {
        clean[key] = redactSensitive(val, depth + 1);
      }
    }
    for (const sym of Object.getOwnPropertySymbols(value)) {
      clean[sym] = value[sym];
    }
    return clean;
  }
  return value;
}

export const redactFormat = winston.format((info) => {
  for (const key of Object.keys(info)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      info[key] = '[REDACTED]';
    } else {
      info[key] = redactSensitive(info[key], 1);
    }
  }
  return info;
});

const devFormat = printf(({ level, message, timestamp: ts, stack, ...meta }) => {
  const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
  return `${ts} [${level}]: ${stack || message}${metaStr}`;
});

export const logger = winston.createLogger({
  level: env.logLevel,
  silent: env.isTest && !process.env.LOG_LEVEL,
  format: combine(
    redactFormat(),
    timestamp(),
    errors({ stack: true }),
    env.isProduction ? json() : combine(colorize(), devFormat)
  ),
  transports: [new winston.transports.Console()]
});
