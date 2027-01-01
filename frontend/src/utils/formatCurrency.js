import { SUPPORTED_CURRENCIES, DEFAULT_CURRENCY } from '../constants/index.js';

export function formatMoney(minorAmount, currencyCode = DEFAULT_CURRENCY) {
  const meta = SUPPORTED_CURRENCIES[currencyCode] || SUPPORTED_CURRENCIES[DEFAULT_CURRENCY];
  const numeric = Number(minorAmount || 0) / 10 ** meta.minorUnitDecimals;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: meta.minorUnitDecimals,
    maximumFractionDigits: meta.minorUnitDecimals
  }).format(numeric);
  return `${meta.symbol} ${formatted}`;
}

export const TRANSIT_TIME_ZONE = 'Africa/Addis_Ababa';

export function formatUtcDateTime(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: TRANSIT_TIME_ZONE
  }).format(date);
}

export function formatTimeOnly(value) {
  if (!value) return '--:--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--:--';
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TRANSIT_TIME_ZONE
  }).format(date);
}

export function formatDateShort(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: TRANSIT_TIME_ZONE
  }).format(date);
}

export function formatAddisDateKey(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: TRANSIT_TIME_ZONE
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return year && month && day ? `${year}-${month}-${day}` : '';
}

export function makeIdempotencyKey(prefix = 'idem') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
