export const handler = async (event, context = {}) => {
  let summary = null;
  if (typeof context.expireReservationsFn === 'function') {
    summary = await context.expireReservationsFn();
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
