import crypto from 'node:crypto';
import { Op } from 'sequelize';
import { BaseRepository } from './base.repository.js';
import { IdempotencyRecord } from '../models/index.js';

export function hashRequestPayload(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload || {})).digest('hex');
}

export class IdempotencyRepository extends BaseRepository {
  constructor() {
    super(IdempotencyRecord);
  }

  async findActive(idempotencyKey, scope, { transaction = null } = {}) {
    return this.model.findOne({
      where: {
        idempotencyKey,
        scope,
        expiresAt: { [Op.gt]: new Date() }
      },
      transaction
    });
  }

  async saveResponse(
    { idempotencyKey, scope, userId = null, requestHash, responseStatus, responseBody, ttlHours = 24 },
    { transaction = null } = {}
  ) {
    const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000);
    const existing = await this.model.findOne({
      where: { idempotencyKey, scope },
      transaction
    });

    if (existing) {
      return existing.update(
        { requestHash, responseStatus, responseBody, expiresAt },
        { transaction }
      );
    }

    return this.model.create(
      {
        idempotencyKey,
        scope,
        userId,
        requestHash,
        responseStatus,
        responseBody,
        expiresAt
      },
      { transaction }
    );
  }
}

export const idempotencyRepository = new IdempotencyRepository();
