import { processBookingQueueMessage } from './documents.js';
import { env } from '../config/environment.js';
import { logger } from '../config/logger.js';
import { sqsService } from '../integrations/aws/sqs.service.js';
import { outboxRelay } from '../events/outboxRelay.js';
import { bookingService } from '../services/booking/booking.service.js';
import { notificationService } from '../services/notification/notification.service.js';
import { handler as ticketGeneratorHandler } from '../../../lambdas/ticket-generator/index.js';
import { handler as notificationWorkerHandler } from '../../../lambdas/notification-worker/index.js';
import { handler as bookingExpirationHandler } from '../../../lambdas/booking-expiration/index.js';

const POLL_INTERVAL_MS = 3000;
let running = true;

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

    let count = 0;
    for (const [index, msg] of messages.entries()) {
      try {
        await processBatchFn({ Records: [eventPayload.Records[index]] });
      } catch (error) {
        logger.warn('Leaving message for retry', { queueName, messageId: msg.MessageId, error: error.message });
        continue;
      }
      count += 1;
      await sqsService.deleteMessage({ queueUrl, receiptHandle: msg.ReceiptHandle });
    }

    logger.info('Local worker processed SQS batch', {
      queueName,
      count
    });
    return count;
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

  const bookingCount = process.env.BOOKING_CONSUMER === 'lambda' ? 0 : await pollQueue(
    env.aws.sqsBookingQueueName,
    (event) => ticketGeneratorHandler(event, { processTicketFn: processBookingQueueMessage }),
    { waitTimeSeconds }
  );

  const notifCount = process.env.NOTIFICATION_CONSUMER === 'lambda' ? 0 : await pollQueue(
    env.aws.sqsNotificationQueueName,
    (event) =>
      notificationWorkerHandler(event, {
        dispatchNotificationFn: (input) => notificationService.dispatchPendingForUserEvent(input)
      }),
    { waitTimeSeconds }
  );

  const expResult = process.env.EXPIRATION_CONSUMER === 'lambda'
    ? { body: JSON.stringify({ summary: { skipped: 'managed-by-lambda' } }) }
    : await bookingExpirationHandler(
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
