export const handler = async (event, context = {}) => {
  const records = Array.isArray(event?.Records) ? event.Records : [event];
  const processed = [];

  for (const record of records) {
    const body = typeof record?.body === 'string' ? safeParse(record.body) : record;
    const paymentId = body?.payload?.paymentId || null;

    if (paymentId) {
      const generate = context.generateReceiptFn ||
        (await import('../../backend/src/jobs/documents.js')).generateAndStoreReceiptPdf;
      const receipt = await generate(paymentId, body);
      processed.push({
        lambda: 'receipt-generator',
        paymentId,
        receiptS3Key: receipt?.receiptS3Key || null,
        processedAt: new Date().toISOString()
      });
    } else {
      processed.push({
        lambda: 'receipt-generator',
        eventType: body?.eventType || 'PING',
        paymentId,
        processedAt: new Date().toISOString()
      });
    }
  }

  return {
    statusCode: 200,
    body: JSON.stringify({
      ok: true,
      handler: 'receipt-generator',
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
