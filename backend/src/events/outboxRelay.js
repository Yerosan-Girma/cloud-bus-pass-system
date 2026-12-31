import { Op } from 'sequelize';
import { sequelize, TransactionalOutboxEvent } from '../models/index.js';
import { sqsService } from '../integrations/aws/sqs.service.js';
import { snsService } from '../integrations/aws/sns.service.js';
import { dynamodbService } from '../integrations/aws/dynamodb.service.js';
import { env } from '../config/environment.js';
import { logger } from '../config/logger.js';
import { createEventEnvelope } from '@cloud-bus-pass/shared/event-schemas';

const BOOKING_QUEUE_EVENTS = new Set([
  'BOOKING_CREATED',
  'BOOKING_CONFIRMED',
  'BOOKING_CANCELLED',
  'BOOKING_EXPIRED',
  'TICKET_REISSUED',
  'PASS_PURCHASED',
  'PASS_RENEWED',
  'LATE_PAYMENT_RECONCILIATION'
]);

const SNS_BROADCAST_EVENTS = new Set([
  'BOOKING_CONFIRMED',
  'TICKET_GENERATED',
  'TRIP_CANCELLED',
  'REFUND_PROCESSED',
  'PASS_PURCHASED',
  'PASS_RENEWED',
  'LATE_PAYMENT_RECONCILIATION'
]);

const MAX_ATTEMPTS = 5;

export class OutboxRelay {
  async dispatchPendingBatch(batchSize = 25) {
    const claimedEvents = await sequelize.transaction(async (transaction) => {
      const rows = await TransactionalOutboxEvent.findAll({
        where: {
          status: { [Op.in]: ['PENDING', 'RETRYING', 'PROCESSING'] },
          nextAttemptAt: { [Op.lte]: new Date() }
        },
        limit: batchSize,
        order: [['createdAt', 'ASC']],
        lock: transaction.LOCK.UPDATE,
        skipLocked: true,
        transaction
      });

      for (const row of rows) {
        // nextAttemptAt doubles as a renewable claim deadline. A crashed batch can be reclaimed.
        await row.update({ status: 'PROCESSING', nextAttemptAt: new Date(Date.now() + 300_000) }, { transaction });
      }
      return rows;
    });

    if (claimedEvents.length === 0) {
      return { processed: 0, published: 0, failed: 0 };
    }

    let published = 0;
    let failed = 0;

    for (const evt of claimedEvents) {
      const finish = (changes) => TransactionalOutboxEvent.update(changes, {
        where: { id: evt.id, status: 'PROCESSING', nextAttemptAt: evt.nextAttemptAt }
      });
      try {
        const envelope = createEventEnvelope({
          eventType: evt.eventType,
          aggregateId: evt.aggregateId,
          payload: {
            ...evt.payload,
            outboxEventId: evt.id
          },
          correlationId: evt.correlationId || evt.id
        });

        // 1. Audit/analytics stream write to DynamoDB with idempotent conditional dedup
        await dynamodbService.recordActivityEvent({
          eventType: evt.eventType,
          aggregateId: evt.aggregateId,
          payload: envelope.payload,
          correlationId: envelope.correlationId,
          dedupKey: `OUTBOX#${evt.id}`
        });

        if (evt.eventType === 'TICKET_VALIDATED') {
          await dynamodbService.recordTicketScanEvent({
            ticketId: evt.payload?.ticketId,
            ticketReference: evt.payload?.ticketReference,
            tripId: evt.payload?.tripId,
            inspectorId: evt.payload?.inspectorId,
            validationResult: evt.payload?.validationResult || 'UNKNOWN',
            failureReason: evt.payload?.failureReason || null,
            correlationId: envelope.correlationId
          });
        }

        // 2. SQS queue dispatch for asynchronous background generation
        if (BOOKING_QUEUE_EVENTS.has(evt.eventType)) {
          await sqsService.sendMessage({
            queueName: env.aws.sqsBookingQueueName,
            payload: envelope
          });
        }

        // 3. SNS topic fan-out (which fans into notification SQS queue)
        if (SNS_BROADCAST_EVENTS.has(evt.eventType)) {
          await snsService.publishNotification({
            subject: evt.eventType,
            message: envelope
          });
        }

        const [saved] = await finish({
          status: 'PUBLISHED',
          attempts: Number(evt.attempts || 0) + 1,
          publishedAt: new Date(),
          lastError: null
        });
        published += saved;
      } catch (err) {
        const nextAttempts = Number(evt.attempts || 0) + 1;
        const exhausted = nextAttempts >= MAX_ATTEMPTS;
        const delaySec = Math.min(300, 5 * 2 ** nextAttempts);

        await finish({
          status: exhausted ? 'FAILED' : 'RETRYING',
          attempts: nextAttempts,
          nextAttemptAt: new Date(Date.now() + delaySec * 1000),
          lastError: String(err.message || err).slice(0, 1000)
        });
        failed += 1;
        logger.warn('Outbox relay dispatch error', {
          outboxEventId: evt.id,
          eventType: evt.eventType,
          attempts: nextAttempts,
          exhausted,
          error: err.message
        });
      }
    }

    return { processed: claimedEvents.length, published, failed };
  }

  async retryFailedEvents() {
    const [updated] = await TransactionalOutboxEvent.update(
      {
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: new Date(),
        lastError: null
      },
      {
        where: { status: 'FAILED' }
      }
    );
    return { resetCount: updated };
  }
}

export const outboxRelay = new OutboxRelay();
