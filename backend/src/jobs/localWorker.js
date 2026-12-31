import { env } from '../config/environment.js';
import { logger } from '../config/logger.js';
import { Payment, Booking, BusPass } from '../models/index.js';
import { sqsService } from '../integrations/aws/sqs.service.js';
import { s3Service } from '../integrations/aws/s3.service.js';
import { dynamodbService } from '../integrations/aws/dynamodb.service.js';
import { outboxRelay } from '../events/outboxRelay.js';
import { bookingService } from '../services/booking/booking.service.js';
import { ticketService } from '../services/ticket/ticket.service.js';
import { notificationService } from '../services/notification/notification.service.js';
import { generateReceiptPdfBuffer } from '../utils/pdfGenerator.js';
import { handler as ticketGeneratorHandler } from '../../../lambdas/ticket-generator/index.js';
import { handler as receiptGeneratorHandler } from '../../../lambdas/receipt-generator/index.js';
import { handler as notificationWorkerHandler } from '../../../lambdas/notification-worker/index.js';
import { handler as bookingExpirationHandler } from '../../../lambdas/booking-expiration/index.js';

const POLL_INTERVAL_MS = 3000;
let running = true;

async function generateAndStoreReceiptPdf(paymentId) {
  const payment = await Payment.findByPk(paymentId);
  if (!payment || payment.receiptS3Key) return { skipped: true };

  const booking = payment.bookingId ? await Booking.findByPk(payment.bookingId) : null;
  const busPass = payment.busPassId ? await BusPass.findByPk(payment.busPassId) : null;

  const pdfBuffer = await generateReceiptPdfBuffer({ payment, booking, busPass });
  const key = `receipts/${payment.userId}/${payment.paymentReference}.pdf`;

  await s3Service.putObject({
    bucket: env.aws.s3TicketBucket,
    key,
    body: pdfBuffer,
    contentType: 'application/pdf'
  });

  await payment.update({ receiptS3Key: key });
  return { paymentId: payment.id, receiptS3Key: key };
}

async function processBookingQueueMessage(envelope) {
  const dedupKey = envelope?.correlationId || envelope?.payload?.outboxEventId || null;
  if (dedupKey) {
    const dedup = await dynamodbService.recordActivityEvent({
      eventType: `WORKER_${envelope.eventType}`,
      aggregateId: envelope.aggregateId,
      payload: { source: 'local-worker' },
      dedupKey: `SQS_DONE#${dedupKey}#${envelope.eventType}`
    });
    if (dedup?.duplicate) {
      return { skippedDuplicate: true };
    }
  }

  if (envelope?.eventType === 'BOOKING_CONFIRMED') {
    const ticketIds = envelope?.payload?.ticketIds || [];
    for (const ticketId of ticketIds) {
      await ticketService.generateTicketPdfAndStore(ticketId, {
        correlationId: envelope.correlationId
      });
    }
    if (envelope?.payload?.paymentId) {
      await receiptGeneratorHandler(envelope, {
        generateReceiptFn: generateAndStoreReceiptPdf
      });
    }
    return { generatedTickets: ticketIds.length };
  }

  if (envelope?.eventType === 'TICKET_REISSUED' && envelope?.aggregateId) {
    await ticketService.generateTicketPdfAndStore(envelope.aggregateId, {
      correlationId: envelope.correlationId
    });
    return { reissuedTicketId: envelope.aggregateId };
  }

  if (
    ['PASS_PURCHASED', 'PASS_RENEWED'].includes(envelope?.eventType) &&
    envelope?.payload?.paymentId
  ) {
    await receiptGeneratorHandler(envelope, {
      generateReceiptFn: generateAndStoreReceiptPdf
    });
    return { receiptForPassPayment: envelope.payload.paymentId };
  }

  return { acknowledged: envelope?.eventType || 'UNKNOWN' };
}

async function pollQueue(queueName, processBatchFn, { waitTimeSeconds = 2 } = {}) {
  try {
    const queueUrl = await sqsService.getQueueUrl(queueName);
    const messages = await sqsService.receiveMessages({
      queueUrl,
      maxNumberOfMessages: 5,
      waitTimeSeconds
    });

    if (messages.length === 0) return 0;

    const eventPayload = {
      Records: messages.map((m) => ({
        messageId: m.MessageId,
        body: m.Body,
        receiptHandle: m.ReceiptHandle
      }))
    };

    await processBatchFn(eventPayload);

    for (const msg of messages) {
      await sqsService.deleteMessage({ queueUrl, receiptHandle: msg.ReceiptHandle });
    }

    logger.info('Local worker processed SQS batch', {
      queueName,
      count: messages.length
    });
    return messages.length;
  } catch (error) {
    logger.warn('Local worker poll warning (waiting for LocalStack/queue)', {
      queueName,
      error: error.message
    });
    return 0;
  }
}

export async function runOnce({ waitTimeSeconds = 0 } = {}) {
  const outboxSummary = await outboxRelay.dispatchPendingBatch(25);

  const bookingCount = await pollQueue(
    env.aws.sqsBookingQueueName,
    (event) => ticketGeneratorHandler(event, { processTicketFn: processBookingQueueMessage }),
    { waitTimeSeconds }
  );

  const notifCount = await pollQueue(
    env.aws.sqsNotificationQueueName,
    (event) =>
      notificationWorkerHandler(event, {
        dispatchNotificationFn: (input) => notificationService.dispatchPendingForUserEvent(input)
      }),
    { waitTimeSeconds }
  );

  const expResult = await bookingExpirationHandler(
    { source: 'local-scheduler-fallback' },
    { expireReservationsFn: () => bookingService.expireStaleReservations(50) }
  );

  return {
    outboxSummary,
    bookingCount,
    notifCount,
    expiration: JSON.parse(expResult.body).summary
  };
}

async function startWorkerLoop() {
  if (!env.localWorkerFallback) {
    logger.info('LOCAL_WORKER_FALLBACK is disabled; exiting local worker.');
    return;
  }

  logger.info('Local background worker started (Outbox + SQS + Expiration fallback)', {
    endpoint: env.aws.endpointUrl,
    bookingQueue: env.aws.sqsBookingQueueName,
    notificationQueue: env.aws.sqsNotificationQueueName
  });

  while (running) {
    try {
      await runOnce({ waitTimeSeconds: 2 });
    } catch (err) {
      logger.error('Local worker iteration error', { error: err.message });
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

process.on('SIGINT', () => {
  running = false;
  logger.info('Local worker shutting down (SIGINT)');
});

process.on('SIGTERM', () => {
  running = false;
  logger.info('Local worker shutting down (SIGTERM)');
});

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('localWorker.js')) {
  startWorkerLoop();
}
