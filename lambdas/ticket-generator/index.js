export const handler = async (event, context = {}) => {
  const records = Array.isArray(event?.Records) ? event.Records : [event];
  const processed = [];

  for (const record of records) {
    const body = typeof record?.body === 'string' ? safeParse(record.body) : record;
    const eventType = body?.eventType || 'PING';

    if (eventType !== 'PING' || record?.body) {
      const processTicket = context.processTicketFn ||
        (await import('../../backend/src/jobs/documents.js')).processBookingQueueMessage;
      const result = await processTicket(body);
      processed.push({
        lambda: 'ticket-generator',
        messageId: record?.messageId || 'direct-invoke',
        eventType,
        aggregateId: body?.aggregateId || null,
        result,
        processedAt: new Date().toISOString()
      });
    } else {
      processed.push({
        lambda: 'ticket-generator',
        messageId: record?.messageId || 'direct-invoke',
        eventType,
        aggregateId: body?.aggregateId || null,
        processedAt: new Date().toISOString()
      });
    }
  }

  return {
    statusCode: 200,
    body: JSON.stringify({
      ok: true,
      handler: 'ticket-generator',
      count: processed.length,
      processed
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
