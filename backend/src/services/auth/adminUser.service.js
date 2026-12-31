import { sequelize } from '../../models/index.js';
import { userRepository } from '../../repositories/user.repository.js';
import { refreshTokenRepository } from '../../repositories/refreshToken.repository.js';
import { auditLogRepository } from '../../repositories/auditLog.repository.js';
import { ApiError } from '../../utils/ApiError.js';
import { HTTP_STATUS, ACCOUNT_STATUS } from '../../constants/index.js';

export class AdminUserService {
  constructor({
    users = userRepository,
    refreshTokens = refreshTokenRepository,
    auditLogs = auditLogRepository
  } = {}) {
    this.users = users;
    this.refreshTokens = refreshTokens;
    this.auditLogs = auditLogs;
  }

  async listUsers(filters) {
    return this.users.listPaginated(filters);
  }

  async updateUserStatus({ targetUserId, status, reason = null }, actorContext = {}) {
    if (actorContext.userId === targetUserId && status !== ACCOUNT_STATUS.ACTIVE) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Administrators cannot suspend or lock their own account', {
        code: 'SELF_STATUS_CHANGE_FORBIDDEN'
      });
    }

    const user = await this.users.findByPk(targetUserId);
    if (!user) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'User not found', { code: 'USER_NOT_FOUND' });
    }

    const beforeState = { status: user.status };

    await sequelize.transaction(async (transaction) => {
      await user.update(
        {
          status,
          lockedUntil: status === ACCOUNT_STATUS.ACTIVE ? null : user.lockedUntil,
          failedLoginAttempts: status === ACCOUNT_STATUS.ACTIVE ? 0 : user.failedLoginAttempts
        },
        { transaction }
      );

      if (status !== ACCOUNT_STATUS.ACTIVE) {
        await this.refreshTokens.revokeAllForUser(user.id, {
          reason: `ADMIN_STATUS_${status}`,
          transaction
        });
      }

      await this.auditLogs.record(
        {
          actorUserId: actorContext.userId,
          actorRole: actorContext.role,
          action: 'ADMIN_USER_STATUS_UPDATED',
          entityType: 'User',
          entityId: user.id,
          beforeState,
          afterState: { status, reason },
          ipAddress: actorContext.ipAddress,
          userAgent: actorContext.userAgent,
          correlationId: actorContext.correlationId
        },
        { transaction }
      );
    });

    return user;
  }

  async updateUserRole({ targetUserId, role }, actorContext = {}) {
    if (actorContext.userId === targetUserId) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Administrators cannot change their own role', {
        code: 'SELF_ROLE_CHANGE_FORBIDDEN'
      });
    }

    const user = await this.users.findByPk(targetUserId);
    if (!user) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'User not found', { code: 'USER_NOT_FOUND' });
    }

    const beforeState = { role: user.role };

    await sequelize.transaction(async (transaction) => {
      await user.update({ role }, { transaction });
      await this.auditLogs.record(
        {
          actorUserId: actorContext.userId,
          actorRole: actorContext.role,
          action: 'ADMIN_USER_ROLE_UPDATED',
          entityType: 'User',
          entityId: user.id,
          beforeState,
          afterState: { role },
          ipAddress: actorContext.ipAddress,
          userAgent: actorContext.userAgent,
          correlationId: actorContext.correlationId
        },
        { transaction }
      );
    });

    return user;
  }

  async listAuditLogs(filters) {
    return this.auditLogs.listPaginated(filters);
  }
}

export const adminUserService = new AdminUserService();
