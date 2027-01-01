import { Op } from 'sequelize';
import { sendEmail, emailEnabled } from '../../integrations/aws/email.js';
import { logger } from '../../config/logger.js';
import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { sequelize, User } from '../../models/index.js';
import { userRepository } from '../../repositories/user.repository.js';
import { refreshTokenRepository } from '../../repositories/refreshToken.repository.js';
import { auditLogRepository } from '../../repositories/auditLog.repository.js';
import { outboxRepository } from '../../repositories/outbox.repository.js';
import { ApiError } from '../../utils/ApiError.js';
import { HTTP_STATUS, USER_ROLES, ACCOUNT_STATUS } from '../../constants/index.js';
import { env } from '../../config/environment.js';
import {
  sha256Hex,
  generateOpaqueToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  parseExpiryToMs
} from '../../utils/tokens.js';

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const RESET_TOKEN_MINUTES = 30;

function sanitizeUser(user) {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    fullName: user.fullName,
    role: user.role,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

export class AuthService {
  constructor({
    users = userRepository,
    refreshTokens = refreshTokenRepository,
    auditLogs = auditLogRepository,
    outbox = outboxRepository,
    onPasswordResetToken = null
  } = {}) {
    this.users = users;
    this.refreshTokens = refreshTokens;
    this.auditLogs = auditLogs;
    this.outbox = outbox;
    this.onPasswordResetToken = onPasswordResetToken;
  }

  getBcryptRounds() {
    return env.isTest ? 10 : 12;
  }

  async issueSessionTokens(user, { familyId = null, ipAddress = null, userAgent = null, transaction = null } = {}) {
    const tokenId = crypto.randomUUID();
    const resolvedFamilyId = familyId || crypto.randomUUID();
    const refreshToken = signRefreshToken({
      userId: user.id,
      tokenId,
      familyId: resolvedFamilyId
    });
    const accessToken = signAccessToken(user);
    const csrfToken = generateOpaqueToken(24);
    const expiresAt = new Date(Date.now() + parseExpiryToMs(env.jwt.refreshExpiry));

    await this.refreshTokens.create(
      {
        id: tokenId,
        userId: user.id,
        tokenHash: sha256Hex(refreshToken),
        familyId: resolvedFamilyId,
        expiresAt,
        ipAddress,
        userAgent
      },
      { transaction }
    );

    return {
      accessToken,
      refreshToken,
      csrfToken,
      tokenId,
      familyId: resolvedFamilyId,
      expiresAt
    };
  }

  async register({ email, phone = null, password, fullName }, context = {}) {
    const normalizedEmail = String(email).trim().toLowerCase();
    const normalizedPhone = phone ? String(phone).trim() : null;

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

    const passwordHash = await bcrypt.hash(password, this.getBcryptRounds());

    return sequelize.transaction(async (transaction) => {
      const user = await this.users.create(
        {
          email: normalizedEmail,
          phone: normalizedPhone,
          passwordHash,
          fullName: String(fullName).trim(),
          role: USER_ROLES.PASSENGER,
          status: ACCOUNT_STATUS.ACTIVE
        },
        { transaction }
      );

      const session = await this.issueSessionTokens(user, {
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        transaction
      });

      await this.auditLogs.record(
        {
          actorUserId: user.id,
          actorRole: user.role,
          action: 'AUTH_REGISTER',
          entityType: 'User',
          entityId: user.id,
          afterState: { email: user.email, role: user.role, status: user.status },
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          correlationId: context.correlationId
        },
        { transaction }
      );

      return {
        user: sanitizeUser(user),
        ...session
      };
    });
  }

  async login({ email, password }, context = {}) {
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await this.users.findByEmailWithSecrets(normalizedEmail);

    if (!user) {
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Invalid email or password', {
        code: 'INVALID_CREDENTIALS'
      });
    }

    if (user.status === ACCOUNT_STATUS.SUSPENDED) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Account is suspended. Contact administrator.', {
        code: 'ACCOUNT_SUSPENDED'
      });
    }

    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
      throw new ApiError(HTTP_STATUS.LOCKED, 'Account temporarily locked due to failed login attempts', {
        code: 'ACCOUNT_LOCKED'
      });
    }

    if (user.status === ACCOUNT_STATUS.LOCKED && (!user.lockedUntil || new Date(user.lockedUntil).getTime() <= Date.now())) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Account is locked. Contact administrator or reset password.', {
        code: 'ACCOUNT_LOCKED'
      });
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;
      await user.update({
        failedLoginAttempts: nextAttempts,
        lockedUntil: shouldLock ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000) : null
      });

      await this.auditLogs.record({
        actorUserId: user.id,
        actorRole: user.role,
        action: shouldLock ? 'AUTH_ACCOUNT_LOCKED' : 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        afterState: { failedLoginAttempts: nextAttempts, locked: shouldLock },
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        correlationId: context.correlationId
      });

      if (shouldLock) {
        throw new ApiError(
          HTTP_STATUS.LOCKED,
          `Account locked for ${LOCKOUT_MINUTES} minutes due to repeated failed attempts`,
          { code: 'ACCOUNT_LOCKED' }
        );
      }

      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Invalid email or password', {
        code: 'INVALID_CREDENTIALS'
      });
    }

    return sequelize.transaction(async (transaction) => {
      await user.update(
        {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date()
        },
        { transaction }
      );

      const session = await this.issueSessionTokens(user, {
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        transaction
      });

      await this.auditLogs.record(
        {
          actorUserId: user.id,
          actorRole: user.role,
          action: 'AUTH_LOGIN_SUCCESS',
          entityType: 'User',
          entityId: user.id,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          correlationId: context.correlationId
        },
        { transaction }
      );

      return {
        user: sanitizeUser(user),
        ...session
      };
    });
  }

  async refreshSession({ refreshToken }, context = {}) {
    if (!refreshToken) {
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Refresh token missing', {
        code: 'REFRESH_TOKEN_MISSING'
      });
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Invalid or expired refresh token', {
        code: 'REFRESH_TOKEN_INVALID'
      });
    }

    const tokenHash = sha256Hex(refreshToken);
    const storedToken = await this.refreshTokens.findByTokenHash(tokenHash);

    if (!storedToken) {
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Refresh token not recognized', {
        code: 'REFRESH_TOKEN_INVALID'
      });
    }

    // Reuse detection: if a rotated/revoked token is replayed, revoke the entire session family
    if (storedToken.revokedAt) {
      await sequelize.transaction(async (transaction) => {
        await this.refreshTokens.revokeFamily(storedToken.familyId, {
          reason: 'TOKEN_REUSE_DETECTED',
          transaction
        });
        await this.auditLogs.record(
          {
            actorUserId: storedToken.userId,
            action: 'AUTH_REFRESH_TOKEN_REUSE_DETECTED',
            entityType: 'RefreshToken',
            entityId: storedToken.id,
            afterState: { familyId: storedToken.familyId },
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
            correlationId: context.correlationId
          },
          { transaction }
        );
      });

      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Refresh token reuse detected. Session revoked.', {
        code: 'REFRESH_TOKEN_REUSE'
      });
    }

    if (new Date(storedToken.expiresAt).getTime() <= Date.now()) {
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Refresh token expired', {
        code: 'REFRESH_TOKEN_EXPIRED'
      });
    }

    const user = await User.findByPk(decoded.sub);
    if (!user || user.status !== ACCOUNT_STATUS.ACTIVE) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Account is not active', {
        code: 'ACCOUNT_INACTIVE'
      });
    }

    return sequelize.transaction(async (transaction) => {
      const nextSession = await this.issueSessionTokens(user, {
        familyId: storedToken.familyId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        transaction
      });

      await this.refreshTokens.revokeToken(storedToken.id, {
        reason: 'ROTATED',
        replacedByTokenId: nextSession.tokenId,
        transaction
      });

      return {
        user: sanitizeUser(user),
        ...nextSession
      };
    });
  }

  async logout({ refreshToken = null, allSessions = false, userId = null }, context = {}) {
    await sequelize.transaction(async (transaction) => {
      let actorId = userId;

      if (refreshToken) {
        const stored = await this.refreshTokens.findByTokenHash(sha256Hex(refreshToken), { transaction });
        if (stored) {
          actorId = actorId || stored.userId;
          await this.refreshTokens.revokeToken(stored.id, {
            reason: 'USER_LOGOUT',
            transaction
          });
        }
      }

      if (allSessions && actorId) {
        await this.refreshTokens.revokeAllForUser(actorId, {
          reason: 'USER_LOGOUT_ALL',
          transaction
        });
      }

      if (actorId) {
        await this.auditLogs.record(
          {
            actorUserId: actorId,
            action: allSessions ? 'AUTH_LOGOUT_ALL' : 'AUTH_LOGOUT',
            entityType: 'User',
            entityId: actorId,
            ipAddress: context.ipAddress,
            userAgent: context.userAgent,
            correlationId: context.correlationId
          },
          { transaction }
        );
      }
    });

    return { loggedOut: true };
  }

  async requestVerification(userId, deliver = sendEmail) {
    const user = await this.users.findByPk(userId);
    if (!user || user.emailVerifiedAt) throw new ApiError(409, 'Email already verified or unavailable');
    const code = generateOpaqueToken(8);
    await user.update({
      verificationHash: sha256Hex(user.email + ':' + code),
      verificationExpiresAt: new Date(Date.now() + 15 * 60000)
    });
    await deliver(user.email, 'Verify your BusGo email', 'Enter this code in Profile within 15 minutes: ' + code);
  }

  async verifyEmail(userId, code) {
    const user = await this.users.findByPk(userId);
    if (!user) throw new ApiError(404, 'Account unavailable');
    const [updated] = await User.update({
      emailVerifiedAt: new Date(), verificationHash: null, verificationExpiresAt: null
    }, { where: {
      id: userId, email: user.email, emailVerifiedAt: null,
      verificationHash: sha256Hex(user.email + ':' + code),
      verificationExpiresAt: { [Op.gt]: new Date() }
    } });
    if (!updated) throw new ApiError(400, 'Invalid or expired verification code');
  }

  async forgotPassword({ email }, context = {}) {
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await this.users.findByEmailWithSecrets(normalizedEmail);

    if (!user || user.status === ACCOUNT_STATUS.SUSPENDED) {
      return { resetInitiated: true };
    }

    const rawToken = generateOpaqueToken(32);
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60 * 1000);

    await sequelize.transaction(async (transaction) => {
      await user.update(
        {
          passwordResetTokenHash: tokenHash,
          passwordResetExpiresAt: expiresAt
        },
        { transaction }
      );

      await this.outbox.enqueue(
        {
          aggregateType: 'User',
          aggregateId: user.id,
          eventType: 'PASSWORD_RESET_REQUESTED',
          payload: {
            userId: user.id,
            email: user.email,
            expiresAt: expiresAt.toISOString()
          },
          correlationId: context.correlationId
        },
        { transaction }
      );

      await this.auditLogs.record(
        {
          actorUserId: user.id,
          actorRole: user.role,
          action: 'AUTH_FORGOT_PASSWORD',
          entityType: 'User',
          entityId: user.id,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          correlationId: context.correlationId
        },
        { transaction }
      );
    });

    if (typeof this.onPasswordResetToken === 'function') {
      await this.onPasswordResetToken({ userId: user.id, email: user.email, token: rawToken, expiresAt });
    } else if (emailEnabled()) {
      const link = new URL('/auth/reset-password', env.frontendUrl);
      link.hash = 'token=' + rawToken;
      await sendEmail(user.email, 'Reset your BusGo password', 'Open this link within 30 minutes: ' + link.href)
        .catch(() => logger.warn('Password reset delivery failed', { userId: user.id }));
    }

    return { resetInitiated: true };
  }

  async resetPassword({ token, newPassword }, context = {}) {
    const tokenHash = sha256Hex(token);
    let user = await this.users.findByResetTokenHash(tokenHash);

    if (!user) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Invalid or expired password reset token', {
        code: 'RESET_TOKEN_INVALID'
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, this.getBcryptRounds());

    await sequelize.transaction(async (transaction) => {
      user = await this.users.findByResetTokenHash(tokenHash, { transaction, lock: transaction.LOCK.UPDATE });
      if (!user) throw new ApiError(400, 'Invalid or expired password reset token');
      await user.update(
        {
          passwordHash,
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
          failedLoginAttempts: 0,
          lockedUntil: null,
          status: user.status === ACCOUNT_STATUS.LOCKED ? ACCOUNT_STATUS.ACTIVE : user.status
        },
        { transaction }
      );

      await this.refreshTokens.revokeAllForUser(user.id, {
        reason: 'PASSWORD_RESET',
        transaction
      });

      await this.auditLogs.record(
        {
          actorUserId: user.id,
          actorRole: user.role,
          action: 'AUTH_PASSWORD_RESET',
          entityType: 'User',
          entityId: user.id,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          correlationId: context.correlationId
        },
        { transaction }
      );
    });

    return { passwordReset: true };
  }

  async getProfile(userId) {
    const user = await this.users.findByPk(userId);
    if (!user) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'User not found', { code: 'USER_NOT_FOUND' });
    }
    return sanitizeUser(user);
  }

  async updateProfile(userId, { fullName, phone, currentPassword, newPassword }, context = {}) {
    const user = await this.users.findByIdWithSecrets(userId);
    if (!user) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'User not found', { code: 'USER_NOT_FOUND' });
    }

    const updates = {};
    if (fullName !== undefined) {
      updates.fullName = String(fullName).trim();
    }

    if (phone !== undefined) {
      const normalizedPhone = phone ? String(phone).trim() : null;
      if (normalizedPhone && normalizedPhone !== user.phone) {
        const existingPhone = await this.users.findByPhone(normalizedPhone);
        if (existingPhone && existingPhone.id !== user.id) {
          throw new ApiError(HTTP_STATUS.CONFLICT, 'Phone number is already registered', {
            code: 'PHONE_ALREADY_EXISTS'
          });
        }
      }
      updates.phone = normalizedPhone;
    }

    let passwordChanged = false;
    if (newPassword) {
      if (!currentPassword) {
        throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Current password is required to change password', {
          code: 'CURRENT_PASSWORD_REQUIRED'
        });
      }
      const matches = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!matches) {
        throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Current password is incorrect', {
          code: 'INVALID_CURRENT_PASSWORD'
        });
      }
      updates.passwordHash = await bcrypt.hash(newPassword, this.getBcryptRounds());
      passwordChanged = true;
    }

    await sequelize.transaction(async (transaction) => {
      if (Object.keys(updates).length > 0) {
        await user.update(updates, { transaction });
      }
      if (passwordChanged) {
        await this.refreshTokens.revokeAllForUser(user.id, {
          reason: 'PASSWORD_CHANGED',
          transaction
        });
      }
      await this.auditLogs.record(
        {
          actorUserId: user.id,
          actorRole: user.role,
          action: 'USER_PROFILE_UPDATED',
          entityType: 'User',
          entityId: user.id,
          afterState: {
            fullNameChanged: fullName !== undefined,
            phoneChanged: phone !== undefined,
            passwordChanged
          },
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          correlationId: context.correlationId
        },
        { transaction }
      );
    });

    return sanitizeUser(user);
  }
}

export const authService = new AuthService();
