import { BaseRepository } from './base.repository.js';
import { AuditLog } from '../models/index.js';

export class AuditLogRepository extends BaseRepository {
  constructor() {
    super(AuditLog);
  }

  async record(entry, { transaction = null } = {}) {
    return this.model.create(
      {
        actorUserId: entry.actorUserId || null,
        actorRole: entry.actorRole || null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ? String(entry.entityId) : null,
        beforeState: entry.beforeState || null,
        afterState: entry.afterState || null,
        ipAddress: entry.ipAddress || null,
        userAgent: entry.userAgent || null,
        correlationId: entry.correlationId || null
      },
      { transaction }
    );
  }

  async listPaginated({ page = 1, limit = 25, entityType = null, actorUserId = null } = {}) {
    const where = {};
    if (entityType) where.entityType = entityType;
    if (actorUserId) where.actorUserId = actorUserId;

    const offset = (page - 1) * limit;
    const { rows, count } = await this.model.findAndCountAll({
      where,
      limit,
      offset,
      order: [['createdAt', 'DESC']]
    });

    return {
      items: rows,
      meta: {
        total: count,
        page,
        limit,
        totalPages: Math.ceil(count / limit) || 1
      }
    };
  }
}

export const auditLogRepository = new AuditLogRepository();
