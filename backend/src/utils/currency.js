import { SUPPORTED_CURRENCIES, DEFAULT_CURRENCY } from '../constants/index.js';

export function toMinorUnits(amount, currencyCode = DEFAULT_CURRENCY) {
  const currency = SUPPORTED_CURRENCIES[currencyCode] || SUPPORTED_CURRENCIES[DEFAULT_CURRENCY];
  const factor = 10 ** currency.minorUnitDecimals;
  return Math.round(Number(amount) * factor);
}

export function fromMinorUnits(minorAmount, currencyCode = DEFAULT_CURRENCY) {
  const currency = SUPPORTED_CURRENCIES[currencyCode] || SUPPORTED_CURRENCIES[DEFAULT_CURRENCY];
  const factor = 10 ** currency.minorUnitDecimals;
  return Number((Number(minorAmount) / factor).toFixed(currency.minorUnitDecimals));
}

export function formatCurrency(minorAmount, currencyCode = DEFAULT_CURRENCY) {
  const currency = SUPPORTED_CURRENCIES[currencyCode] || SUPPORTED_CURRENCIES[DEFAULT_CURRENCY];
  const major = fromMinorUnits(minorAmount, currency.code).toFixed(currency.minorUnitDecimals);
  return `${currency.symbol} ${major}`;
}
