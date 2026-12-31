import { Op } from 'sequelize';
import { BaseRepository } from './base.repository.js';
import { BusOperator, OperatorStaff, User } from '../models/index.js';

export class OperatorRepository extends BaseRepository {
  constructor() {
    super(BusOperator);
  }

  async findByIdWithOwner(id) {
    return this.model.findByPk(id, {
      include: [{ model: User, as: 'owner', attributes: ['id', 'fullName', 'email', 'phone'] }]
    });
  }

  async findForUser(userId) {
    const owned = await this.model.findAll({ where: { ownerUserId: userId } });
    const staffLinks = await OperatorStaff.findAll({
      where: { userId, isActive: true },
      include: [{ model: BusOperator, as: 'operator' }]
    });
    const byId = new Map();
    for (const op of owned) byId.set(op.id, op);
    for (const link of staffLinks) {
      if (link.operator) byId.set(link.operator.id, link.operator);
    }
    return Array.from(byId.values());
  }

  async listPaginated({ page = 1, limit = 20, status = null, search = null } = {}) {
    const where = {};
    if (status) where.status = status;
    if (search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { code: { [Op.iLike]: `%${search}%` } }
      ];
    }
    const offset = (page - 1) * limit;
    const { rows, count } = await this.model.findAndCountAll({
      where,
      limit,
      offset,
      order: [['createdAt', 'DESC']],
      include: [{ model: User, as: 'owner', attributes: ['id', 'fullName', 'email'] }]
    });
    return {
      items: rows,
      meta: { total: count, page, limit, totalPages: Math.ceil(count / limit) || 1 }
    };
  }

  async listStaff(operatorId) {
    return OperatorStaff.findAll({
      where: { operatorId },
      include: [{ model: User, as: 'user', attributes: ['id', 'fullName', 'email', 'phone', 'role', 'status'] }],
      order: [['createdAt', 'DESC']]
    });
  }

  async upsertStaff({ operatorId, userId, staffRole, isActive = true }, { transaction = null } = {}) {
    const existing = await OperatorStaff.findOne({ where: { operatorId, userId }, transaction });
    if (existing) {
      return existing.update({ staffRole, isActive }, { transaction });
    }
    return OperatorStaff.create({ operatorId, userId, staffRole, isActive }, { transaction });
  }
}

export const operatorRepository = new OperatorRepository();
