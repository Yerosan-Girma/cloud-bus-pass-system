import { BOOKING_STATUS, HTTP_STATUS } from '../../constants/index.js';
import { ApiError } from '../../utils/ApiError.js';

const ALLOWED_TRANSITIONS = Object.freeze({
  [BOOKING_STATUS.PENDING_PAYMENT]: [
    BOOKING_STATUS.CONFIRMED,
    BOOKING_STATUS.EXPIRED,
    BOOKING_STATUS.CANCELLED,
    BOOKING_STATUS.REFUND_PENDING
  ],
  [BOOKING_STATUS.CONFIRMED]: [
    BOOKING_STATUS.CANCELLED,
    BOOKING_STATUS.REFUND_PENDING
  ],
  [BOOKING_STATUS.REFUND_PENDING]: [
    BOOKING_STATUS.REFUNDED,
    BOOKING_STATUS.CANCELLED
  ],
  [BOOKING_STATUS.EXPIRED]: [
    BOOKING_STATUS.REFUND_PENDING
  ],
  [BOOKING_STATUS.CANCELLED]: [
    BOOKING_STATUS.REFUND_PENDING
  ],
  [BOOKING_STATUS.REFUNDED]: []
});

export function canTransitionBooking(fromStatus, toStatus) {
  const allowed = ALLOWED_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

export function assertValidBookingTransition(fromStatus, toStatus) {
  if (!canTransitionBooking(fromStatus, toStatus)) {
    throw new ApiError(
      HTTP_STATUS.CONFLICT,
      `Invalid booking state transition from ${fromStatus} to ${toStatus}`,
      { code: 'INVALID_BOOKING_TRANSITION' }
    );
  }
}
