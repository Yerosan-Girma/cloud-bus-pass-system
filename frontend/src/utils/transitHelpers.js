import { TRANSIT_IMAGES } from '../assets/index.js';

export function formatDurationMinutes(minutes) {
  const total = Number(minutes || 0);
  if (!Number.isFinite(total) || total <= 0) return 'Express';
  const hrs = Math.floor(total / 60);
  const mins = Math.round(total % 60);
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function calcDurationMinutes(departureTime, arrivalTime) {
  if (!departureTime || !arrivalTime) return 0;
  const dep = new Date(departureTime).getTime();
  const arr = new Date(arrivalTime).getTime();
  if (Number.isNaN(dep) || Number.isNaN(arr) || arr <= dep) return 0;
  return Math.round((arr - dep) / 60000);
}

export function getDeparturePeriod(dateIso) {
  if (!dateIso) return 'MORNING';
  const date = new Date(dateIso);
  if (Number.isNaN(date.getTime())) return 'MORNING';
  const hour = (date.getUTCHours() + 3) % 24;
  if (hour < 12) return 'MORNING';
  if (hour < 18) return 'AFTERNOON';
  return 'EVENING';
}

export function getCorridorPhoto(originCity = '', destCity = '', index = 0) {
  const text = `${originCity} ${destCity}`.toLowerCase();
  if (text.includes('hawassa') || text.includes('lake') || text.includes('rift')) {
    return TRANSIT_IMAGES.hawassaCorridor;
  }
  if (text.includes('adama') || text.includes('express')) {
    return TRANSIT_IMAGES.adamaCorridor;
  }
  const pool = [TRANSIT_IMAGES.adamaCorridor, TRANSIT_IMAGES.hawassaCorridor, TRANSIT_IMAGES.expresswayCoach];
  return pool[index % pool.length];
}

export const AMENITY_META = Object.freeze({
  wifi: { label: 'Onboard Wi-Fi', short: 'Wi-Fi' },
  ac: { label: 'Climate Control AC', short: 'A/C' },
  usbCharging: { label: 'USB Power Outlets', short: 'USB' },
  recliner: { label: 'Reclining Seats', short: 'Recliner' },
  luggage: { label: 'Checked Luggage Bay', short: 'Luggage' },
  gps: { label: 'GPS Route Tracking', short: 'GPS' }
});

export function extractAmenities(amenitiesObj) {
  if (!amenitiesObj || typeof amenitiesObj !== 'object') return [];
  return Object.entries(amenitiesObj)
    .filter(([, enabled]) => Boolean(enabled))
    .map(([key]) => ({
      key,
      label: AMENITY_META[key]?.label || key.replace(/([A-Z])/g, ' $1').trim(),
      short: AMENITY_META[key]?.short || key
    }));
}

export function getPasswordStrength(password = '') {
  const checks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasDigit: /\d/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password)
  };
  const requiredPassed = [checks.minLength, checks.hasUpper, checks.hasLower, checks.hasDigit].filter(Boolean).length;
  const totalScore = requiredPassed + (checks.hasSpecial && checks.minLength ? 1 : 0);

  let label = 'Too weak';
  let tone = 'error';
  if (totalScore >= 5) {
    label = 'Strong';
    tone = 'success';
  } else if (requiredPassed === 4) {
    label = 'Good';
    tone = 'teal';
  } else if (requiredPassed >= 2) {
    label = 'Fair';
    tone = 'warning';
  }

  return {
    checks,
    requiredPassed,
    isValid: requiredPassed === 4,
    scorePercent: Math.min(100, Math.round((totalScore / 5) * 100)),
    label,
    tone
  };
}

export function formatLayoutType(layoutType = 'STANDARD_2X2') {
  if (layoutType === 'VIP_2X1') return 'VIP 2x1 Coach';
  if (layoutType === 'MINIBUS') return 'Executive Minibus';
  return 'Standard 2x2 Coach';
}

export function formatCountdownSeconds(seconds) {
  if (seconds == null || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
