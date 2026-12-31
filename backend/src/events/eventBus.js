import { createEventEnvelope } from '@cloud-bus-pass/shared/event-schemas';
import { sqsService } from '../integrations/aws/sqs.service.js';
import { snsService } from '../integrations/aws/sns.service.js';
import { dynamodbService } from '../integrations/aws/dynamodb.service.js';
import { env } from '../config/environment.js';
import { generateId } from '../utils/generateId.js';

export const eventBus = {
  async publishDomainEvent({ eventType, aggregateId, payload, queueName = env.aws.sqsBookingQueueName, notifyTopic = false }) {
    const eventId = generateId('evt');
    const envelope = createEventEnvelope({
      eventType,
      aggregateId,
      payload,
      correlationId: eventId
    });

    await dynamodbService.putEvent({
      pk: `EVENT#${aggregateId}`,
      sk: `${envelope.occurredAt}#${eventId}`,
      eventId,
      ...envelope
    });

    const sqsResult = await sqsService.sendMessage({
      queueName,
      payload: envelope
    });

    let snsResult = null;
    if (notifyTopic) {
      snsResult = await snsService.publishNotification({
        subject: eventType,
        message: envelope
      });
    }

    return { eventId, envelope, sqsResult, snsResult };
  }
};
