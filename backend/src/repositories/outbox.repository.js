import { BaseRepository } from './base.repository.js';
import { TransactionalOutboxEvent } from '../models/index.js';

export class OutboxRepository extends BaseRepository {
  constructor() {
    super(TransactionalOutboxEvent);
  }

  async enqueue(
    { aggregateType, aggregateId, eventType, payload, correlationId = null },
    { transaction = null } = {}
  ) {
    return this.model.create(
      {
        aggregateType,
        aggregateId: String(aggregateId),
        eventType,
        payload,
        correlationId,
        status: 'PENDING'
      },
      { transaction }
    );
  }
}

export const outboxRepository = new OutboxRepository();
