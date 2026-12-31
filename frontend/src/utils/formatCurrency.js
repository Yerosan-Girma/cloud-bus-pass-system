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

export function formatUtcDateTime(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(date);
}

export function formatTimeOnly(value) {
  if (!value) return '--:--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--:--';
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit'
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
    year: 'numeric'
  }).format(date);
}

export function makeIdempotencyKey(prefix = 'idem') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
