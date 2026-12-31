export const handler = async (event, context = {}) => {
  const records = Array.isArray(event?.Records) ? event.Records : [event];
  const dispatched = [];

  for (let idx = 0; idx < records.length; idx += 1) {
    const record = records[idx];
    const parsed = typeof record?.body === 'string' ? safeParse(record.body) : record;
    if (typeof context.dispatchNotificationFn === 'function' && parsed?.payload?.userId) {
      await context.dispatchNotificationFn({
        userId: parsed.payload.userId,
        eventType: parsed.eventType || 'NOTIFICATION',
        payload: parsed.payload
      });
    }
    dispatched.push({
      lambda: 'notification-worker',
      index: idx,
      messageId: record?.messageId || record?.Sns?.MessageId || 'direct-invoke',
      eventType: parsed?.eventType || 'PING',
      processedAt: new Date().toISOString()
    });
  }

  return {
    statusCode: 200,
    body: JSON.stringify({
      ok: true,
      handler: 'notification-worker',
      count: dispatched.length,
      dispatched
    })
  };
};

function safeParse(str) {
  try {
    return JSON.parse(str);
  } catch {
    return { raw: str };
  }
}
