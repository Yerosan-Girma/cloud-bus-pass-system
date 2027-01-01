import { BaseRepository } from './base.repository.js';
import {
  BusPassPlan,
  BusPass,
  PassUsage,
  BusOperator,
  Route,
  Station,
  User,
  Payment
} from '../models/index.js';

export class BusPassRepository extends BaseRepository {
  constructor() {
    super(BusPass);
  }

  async listActivePlans({ planType = null, operatorId = null } = {}) {
    const where = { isActive: true };
    if (planType) where.planType = planType;
    if (operatorId) where.operatorId = operatorId;

    return BusPassPlan.findAll({
      where,
      include: [
        { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
        {
          model: Route,
          as: 'route',
          include: [
            { model: Station, as: 'originStation' },
            { model: Station, as: 'destinationStation' }
          ]
        }
      ],
      order: [['priceMinor', 'ASC']]
    });
  }

  async findPlanById(planId, { transaction = null } = {}) {
    return BusPassPlan.findByPk(planId, { transaction });
  }

  async findByIdWithDetails(passId, { transaction = null } = {}) {
    return this.model.findByPk(passId, {
      include: [
        {
          model: BusPassPlan,
          as: 'plan',
          include: [
            { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
            {
              model: Route,
              as: 'route',
              include: [
                { model: Station, as: 'originStation' },
                { model: Station, as: 'destinationStation' }
              ]
            }
          ]
        },
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email'] },
        {
          model: PassUsage,
          as: 'usages',
          separate: true,
          order: [['usedAt', 'DESC']],
          limit: 20
        },
        {
          model: Payment,
          as: 'payments',
          separate: true,
          attributes: ['id', 'paymentReference', 'provider', 'amountMinor', 'currency', 'status', 'paidAt', 'createdAt', 'metadata'],
          order: [['createdAt', 'DESC']],
          limit: 5
        }
      ],
      transaction
    });
  }

  async findByTokenId(tokenId, { transaction = null, lock = false } = {}) {
    return this.model.findOne({
      where: { tokenId },
      ...(lock && transaction ? { lock: transaction.LOCK.UPDATE } : {}),
      transaction
    });
  }

  async findByReference(passReference, { transaction = null, lock = false } = {}) {
    return this.model.findOne({
      where: { passReference },
      ...(lock && transaction ? { lock: transaction.LOCK.UPDATE } : {}),
      transaction
    });
  }

  async listByUser(userId, { status = null, page = 1, limit = 20 } = {}) {
    const where = { userId };
    if (status) where.status = status;

    const offset = (page - 1) * limit;
    const { rows, count } = await this.model.findAndCountAll({
      where,
      include: [
        { model: PassUsage, as: 'usages', separate: true, attributes: ['id', 'busPassId', 'usedAt', 'ridesDeducted'],
          order: [['usedAt', 'DESC']], limit: 20 },
        {
          model: Payment,
          as: 'payments',
          separate: true,
          attributes: ['id', 'paymentReference', 'provider', 'amountMinor', 'currency', 'status', 'paidAt', 'createdAt', 'metadata'],
          order: [['createdAt', 'DESC']],
          limit: 5
        },
        {
          model: BusPassPlan,
          as: 'plan',
          include: [
            { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
            {
              model: Route,
              as: 'route',
              include: [
                { model: Station, as: 'originStation' },
                { model: Station, as: 'destinationStation' }
              ]
            }
          ]
        }
      ],
      distinct: true,
      limit,
      offset,
      order: [['createdAt', 'DESC']]
    });

    return {
      items: rows,
      meta: { total: count, page, limit, totalPages: Math.ceil(count / limit) || 1 }
    };
  }
}

export const busPassRepository = new BusPassRepository();
