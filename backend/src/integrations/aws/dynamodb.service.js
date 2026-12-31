import { DescribeTableCommand } from '@aws-sdk/client-dynamodb';
import { PutCommand, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { dynamoClient, docClient } from '../../config/aws.js';
import { env } from '../../config/environment.js';
import { generateId } from '../../utils/generateId.js';

function computeTtlEpoch(daysFromNow = 90) {
  return Math.floor(Date.now() / 1000) + daysFromNow * 86400;
}

export const dynamodbService = {
  async describeTable(tableName = env.aws.dynamoTable) {
    const res = await dynamoClient.send(new DescribeTableCommand({ TableName: tableName }));
    return {
      tableName: res.Table.TableName,
      status: res.Table.TableStatus
    };
  },

  async putEvent(item, tableName = env.aws.dynamoTable, { onlyIfAbsent = false } = {}) {
    const enrichedItem = {
      ttlEpoch: computeTtlEpoch(90),
      ...item
    };

    try {
      await docClient.send(
        new PutCommand({
          TableName: tableName,
          Item: enrichedItem,
          ...(onlyIfAbsent ? { ConditionExpression: 'attribute_not_exists(pk) AND attribute_not_exists(sk)' } : {})
        })
      );
      return { inserted: true, item: enrichedItem };
    } catch (err) {
      if (onlyIfAbsent && err?.name === 'ConditionalCheckFailedException') {
        return { inserted: false, duplicate: true, item: enrichedItem };
      }
      throw err;
    }
  },

  async recordActivityEvent({
    eventType,
    aggregateId,
    payload = {},
    correlationId = null,
    dedupKey = null
  }) {
    const nowIso = new Date().toISOString();
    const id = dedupKey || generateId('dyn');
    return this.putEvent(
      {
        pk: dedupKey ? `DEDUP#${dedupKey}` : `EVENT#${aggregateId}`,
        sk: dedupKey ? eventType : `${nowIso}#${id}`,
        eventId: id,
        eventType,
        aggregateId: String(aggregateId),
        correlationId,
        occurredAt: nowIso,
        payload,
        ttlEpoch: computeTtlEpoch(90)
      },
      env.aws.dynamoTable,
      { onlyIfAbsent: Boolean(dedupKey) }
    );
  },

  async recordTicketScanEvent({
    ticketId,
    ticketReference = null,
    tripId = null,
    inspectorId,
    validationResult,
    failureReason = null,
    correlationId = null
  }) {
    const nowIso = new Date().toISOString();
    const scanId = generateId('scan');
    return this.putEvent({
      pk: `SCAN#${ticketId || ticketReference || 'UNKNOWN'}`,
      sk: `${nowIso}#${scanId}`,
      scanId,
      eventType: 'TICKET_VALIDATED',
      occurredAt: nowIso,
      ticketId,
      ticketReference,
      tripId,
      inspectorId,
      validationResult,
      failureReason,
      correlationId,
      ttlEpoch: computeTtlEpoch(180)
    });
  },

  async recordNotificationDelivery({ notificationId, userId, eventType, channel, status = 'DELIVERED' }) {
    const nowIso = new Date().toISOString();
    return this.putEvent({
      pk: `NOTIF#${userId}`,
      sk: `${nowIso}#${notificationId}`,
      eventType: 'NOTIFICATION_DISPATCHED',
      occurredAt: nowIso,
      notificationId,
      userId,
      channel,
      sourceEventType: eventType,
      status,
      ttlEpoch: computeTtlEpoch(30)
    });
  },

  async getEvent({ pk, sk }, tableName = env.aws.dynamoTable) {
    const res = await docClient.send(
      new GetCommand({
        TableName: tableName,
        Key: { pk, sk }
      })
    );
    return res.Item || null;
  },

  async queryScansByTicket(ticketId, limit = 20) {
    const res = await docClient.send(
      new QueryCommand({
        TableName: env.aws.dynamoTable,
        KeyConditionExpression: 'pk = :pk',
        ExpressionAttributeValues: {
          ':pk': `SCAN#${ticketId}`
        },
        ScanIndexForward: false,
        Limit: limit
      })
    );
    return res.Items || [];
  },

  async queryEventsByType(eventType, limit = 20, tableName = env.aws.dynamoTable) {
    const res = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        IndexName: 'eventType-occurredAt-index',
        KeyConditionExpression: 'eventType = :eventType',
        ExpressionAttributeValues: {
          ':eventType': eventType
        },
        ScanIndexForward: false,
        Limit: limit
      })
    );
    return res.Items || [];
  }
};
