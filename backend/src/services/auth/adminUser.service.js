import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { sequelize, BusOperator, OperatorStaff } from '../../models/index.js';
import { userRepository } from '../../repositories/user.repository.js';
import { refreshTokenRepository } from '../../repositories/refreshToken.repository.js';
import { auditLogRepository } from '../../repositories/auditLog.repository.js';
import { ApiError } from '../../utils/ApiError.js';
import { generateId } from '../../utils/generateId.js';
import { env } from '../../config/environment.js';
import { sendEmail, emailEnabled } from '../../integrations/aws/email.js';
import { HTTP_STATUS, ACCOUNT_STATUS, USER_ROLES } from '../../constants/index.js';

function generateTemporaryPassword() {
  const random = crypto.randomBytes(6).toString('base64url');
  return `Bg!${random}9`;
}

function toSafeUser(user) {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    fullName: user.fullName,
    role: user.role,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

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

  async createUser(payload, actorContext = {}) {
    const normalizedEmail = String(payload.email).trim().toLowerCase();
    const normalizedPhone = payload.phone ? String(payload.phone).trim() : null;

    const existingEmail = await this.users.findByEmail(normalizedEmail);
    if (existingEmail) {
      throw new ApiError(HTTP_STATUS.CONFLICT, 'An account with this email already exists', {
        code: 'EMAIL_ALREADY_EXISTS'
      });
    }

    if (normalizedPhone) {
      const existingPhone = await this.users.findByPhone(normalizedPhone);
      if (existingPhone) {
        throw new ApiError(HTTP_STATUS.CONFLICT, 'An account with this phone number already exists', {
          code: 'PHONE_ALREADY_EXISTS'
        });
      }
    }

    const hadExplicitPassword = Boolean(payload.password && String(payload.password).trim());
    const rawPassword = hadExplicitPassword
      ? String(payload.password)
      : generateTemporaryPassword();
    const rounds = env.isTest ? 10 : 12;
    const passwordHash = await bcrypt.hash(rawPassword, rounds);

    const created = await sequelize.transaction(async (transaction) => {
      const user = await this.users.create(
        {
          email: normalizedEmail,
          phone: normalizedPhone,
          passwordHash,
          fullName: String(payload.fullName).trim(),
          role: payload.role,
          status: ACCOUNT_STATUS.ACTIVE,
          emailVerifiedAt: new Date()
        },
        { transaction }
      );

      let assignedOperator = null;
      if (payload.operatorId && [USER_ROLES.OPERATOR, USER_ROLES.INSPECTOR].includes(payload.role)) {
        const op = await BusOperator.findByPk(payload.operatorId, { transaction });
        if (!op) {
          throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Selected bus operator not found', {
            code: 'OPERATOR_NOT_FOUND'
          });
        }
        await OperatorStaff.create(
          {
            operatorId: op.id,
            userId: user.id,
            staffRole: payload.role === USER_ROLES.OPERATOR ? 'MANAGER' : 'INSPECTOR',
            isActive: true
          },
          { transaction }
        );
        assignedOperator = op;
      } else if (payload.role === USER_ROLES.OPERATOR && payload.operatorName) {
        const code = String(payload.operatorCode || generateId('op'))
          .trim()
          .toUpperCase()
          .slice(0, 40);
        assignedOperator = await BusOperator.create(
          {
            ownerUserId: user.id,
            name: String(payload.operatorName).trim(),
            code,
            contactEmail: normalizedEmail,
            contactPhone: normalizedPhone || '+251900000000',
            licenseNumber: String(payload.operatorLicense || `ET-LIC-${Date.now()}`).trim(),
            status: 'ACTIVE'
          },
          { transaction }
        );
      }

      await this.auditLogs.record(
        {
          actorUserId: actorContext.userId,
          actorRole: actorContext.role,
          action: 'ADMIN_USER_CREATED',
          entityType: 'User',
          entityId: user.id,
          afterState: {
            email: user.email,
            role: user.role,
            operatorId: assignedOperator?.id || null
          },
          ipAddress: actorContext.ipAddress,
          userAgent: actorContext.userAgent,
          correlationId: actorContext.correlationId
        },
        { transaction }
      );

      return { user, assignedOperator };
    });

    if (emailEnabled()) {
      await sendEmail(
        created.user.email,
        `Your BusGo Cloud ${created.user.role} account`,
        `An administrator created your BusGo Cloud account (${created.user.role}). Sign in at ${env.frontendUrl}/auth/login and update your password in Settings.`
      ).catch(() => {});
    }

    return {
      user: toSafeUser(created.user),
      assignedOperator: created.assignedOperator,
      ...(hadExplicitPassword ? {} : { temporaryPassword: rawPassword })
    };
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

  async updateUserRole({ targetUserId, role, operatorId = null }, actorContext = {}) {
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
      if (operatorId && [USER_ROLES.OPERATOR, USER_ROLES.INSPECTOR].includes(role)) {
        const op = await BusOperator.findByPk(operatorId, { transaction });
        if (!op) {
          throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Selected bus operator not found', {
            code: 'OPERATOR_NOT_FOUND'
          });
        }
        const existingStaff = await OperatorStaff.findOne({
          where: { operatorId: op.id, userId: user.id },
          transaction
        });
        const staffRole = role === USER_ROLES.OPERATOR ? 'MANAGER' : 'INSPECTOR';
        if (existingStaff) {
          await existingStaff.update({ staffRole, isActive: true }, { transaction });
        } else {
          await OperatorStaff.create(
            { operatorId: op.id, userId: user.id, staffRole, isActive: true },
            { transaction }
          );
        }
      }
      await this.auditLogs.record(
        {
          actorUserId: actorContext.userId,
          actorRole: actorContext.role,
          action: 'ADMIN_USER_ROLE_UPDATED',
          entityType: 'User',
          entityId: user.id,
          beforeState,
          afterState: { role, operatorId: operatorId || null },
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
