import { Op } from 'sequelize';
import { BaseRepository } from './base.repository.js';
import { RefreshToken } from '../models/index.js';

export class RefreshTokenRepository extends BaseRepository {
  constructor() {
    super(RefreshToken);
  }

  async findByTokenHash(tokenHash, options = {}) {
    return this.model.findOne({
      where: { tokenHash },
      ...options
    });
  }

  async revokeToken(id, { reason = 'ROTATED', replacedByTokenId = null, transaction = null } = {}) {
    return this.model.update(
      {
        revokedAt: new Date(),
        revokedReason: reason,
        replacedByTokenId
      },
      {
        where: { id, revokedAt: null },
        transaction
      }
    );
  }

  async revokeFamily(familyId, { reason = 'TOKEN_REUSE_DETECTED', transaction = null } = {}) {
    return this.model.update(
      {
        revokedAt: new Date(),
        revokedReason: reason
      },
      {
        where: {
          familyId,
          revokedAt: null
        },
        transaction
      }
    );
  }

  async revokeAllForUser(userId, { reason = 'USER_LOGOUT_ALL', transaction = null } = {}) {
    return this.model.update(
      {
        revokedAt: new Date(),
        revokedReason: reason
      },
      {
        where: {
          userId,
          revokedAt: null,
          expiresAt: { [Op.gt]: new Date() }
        },
        transaction
      }
    );
  }
}

export const refreshTokenRepository = new RefreshTokenRepository();
