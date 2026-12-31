export const EVENT_TYPES = Object.freeze({
  BOOKING_CREATED: 'BOOKING_CREATED',
  BOOKING_CONFIRMED: 'BOOKING_CONFIRMED',
  BOOKING_EXPIRED: 'BOOKING_EXPIRED',
  TICKET_GENERATED: 'TICKET_GENERATED',
  TICKET_VALIDATED: 'TICKET_VALIDATED',
  PASS_RENEWED: 'PASS_RENEWED',
  NOTIFICATION_DISPATCHED: 'NOTIFICATION_DISPATCHED'
});

/**
 * Create a standardized event envelope for SQS/SNS/DynamoDB event logging.
 */
export function createEventEnvelope({ eventType, aggregateId, payload = {}, source = 'backend-api', correlationId = null }) {
  if (!eventType) {
    throw new Error('eventType is required to build an event envelope');
  }
  return {
    schemaVersion: '1.0',
    eventType,
    aggregateId: aggregateId || 'unknown',
    source,
    correlationId,
    occurredAt: new Date().toISOString(),
    payload
  };
}
