export const handler = async (event, context = {}) => {
  let summary = null;
  if (typeof context.expireReservationsFn === 'function') {
    summary = await context.expireReservationsFn();
  } else if (event?.source) {
    const { bookingService } = await import('../../backend/src/services/booking/booking.service.js');
    summary = await bookingService.expireStaleReservations(50);
  }

  return {
    statusCode: 200,
    body: JSON.stringify({
      ok: true,
      handler: 'booking-expiration',
      triggerSource: event?.source || 'manual',
      summary,
      checkedAt: new Date().toISOString()
    })
  };
};
