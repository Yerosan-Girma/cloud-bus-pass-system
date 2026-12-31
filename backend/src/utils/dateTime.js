export function nowUtcIso() {
  return new Date().toISOString();
}

export function addMinutes(dateInput, minutes) {
  const date = new Date(dateInput);
  return new Date(date.getTime() + minutes * 60 * 1000);
}

export function isExpired(expiresAt, referenceDate = new Date()) {
  if (!expiresAt) return false;
  return new Date(expiresAt).getTime() <= new Date(referenceDate).getTime();
}
