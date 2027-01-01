export const handler = async (event, context = {}) => {
  const records = Array.isArray(event?.Records) ? event.Records : [event];
  const dispatched = [];

  for (let idx = 0; idx < records.length; idx += 1) {
    const record = records[idx];
    const parsed = typeof record?.body === 'string' ? safeParse(record.body) : record;
    const message = parsed?.Message || record?.Sns?.Message;
    const envelope = message ? JSON.parse(message) : parsed;
    if (envelope?.payload?.userId) {
      const dispatch = context.dispatchNotificationFn || (async (input) => {
        const { notificationService } = await import('../../backend/src/services/notification/notification.service.js');
        return notificationService.dispatchPendingForUserEvent(input);
      });
      await dispatch({
        userId: envelope.payload.userId,
        eventType: envelope.eventType || 'NOTIFICATION',
        payload: envelope.payload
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
