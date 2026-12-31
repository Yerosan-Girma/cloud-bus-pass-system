import { Op } from 'sequelize';
import { BaseRepository } from './base.repository.js';
import { User } from '../models/index.js';

export class UserRepository extends BaseRepository {
  constructor() {
    super(User);
  }

  async findByEmail(email, options = {}) {
    return this.model.findOne({
      where: { email: String(email).trim().toLowerCase() },
      ...options
    });
  }

  async findByEmailWithSecrets(email, options = {}) {
    return this.model.scope('withSecrets').findOne({
      where: { email: String(email).trim().toLowerCase() },
      ...options
    });
  }

  async findByIdWithSecrets(id, options = {}) {
    return this.model.scope('withSecrets').findByPk(id, options);
  }

  async findByPhone(phone, options = {}) {
    if (!phone) return null;
    return this.model.findOne({
      where: { phone: String(phone).trim() },
      ...options
    });
  }

  async findByResetTokenHash(tokenHash, options = {}) {
    return this.model.scope('withSecrets').findOne({
      where: {
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: { [Op.gt]: new Date() }
      },
      ...options
    });
  }

  async listPaginated({ page = 1, limit = 20, role = null, status = null, search = null } = {}) {
    const where = {};
    if (role) where.role = role;
    if (status) where.status = status;
    if (search) {
      where[Op.or] = [
        { email: { [Op.iLike]: `%${search}%` } },
        { fullName: { [Op.iLike]: `%${search}%` } }
      ];
    }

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

export const userRepository = new UserRepository();
