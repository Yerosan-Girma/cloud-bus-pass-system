import { BaseRepository } from './base.repository.js';
import {
  Payment,
  Booking,
  BusPass,
  BusPassPlan,
  BusOperator,
  Trip,
  Route,
  Station,
  Refund
} from '../models/index.js';

export class PaymentRepository extends BaseRepository {
  constructor() {
    super(Payment);
  }

  async findByIdWithDetails(paymentId, { transaction = null } = {}) {
    return this.model.findByPk(paymentId, {
      include: [
        {
          model: Booking,
          as: 'booking',
          include: [
            {
              model: Trip,
              as: 'trip',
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
          ]
        },
        {
          model: BusPass,
          as: 'busPass',
          attributes: { exclude: ['tokenId', 'qrTokenHash'] },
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
            }
          ]
        },
        { model: Refund, as: 'refunds' }
      ],
      transaction
    });
  }

  async findByReference(paymentReference, { transaction = null, lock = false } = {}) {
    return this.model.findOne({
      where: { paymentReference },
      ...(lock && transaction ? { lock: transaction.LOCK.UPDATE } : {}),
      transaction
    });
  }

  async findByProviderRef(providerTransactionRef, { transaction = null, lock = false } = {}) {
    return this.model.findOne({
      where: { providerTransactionRef },
      ...(lock && transaction ? { lock: transaction.LOCK.UPDATE } : {}),
      transaction
    });
  }

  async findByIdempotencyKey(idempotencyKey, { transaction = null } = {}) {
    return this.model.findOne({ where: { idempotencyKey }, transaction });
  }

  async listByUser(userId, { status = null, page = 1, limit = 20 } = {}) {
    const where = { userId };
    if (status) where.status = status;

    const offset = (page - 1) * limit;
    const { rows, count } = await this.model.findAndCountAll({
      where,
      include: [
        { model: Booking, as: 'booking', attributes: ['id', 'bookingReference', 'status', 'tripId'] },
        { model: BusPass, as: 'busPass', attributes: ['id', 'passReference', 'status'] },
        { model: Refund, as: 'refunds' }
      ],
      distinct: true,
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

export const paymentRepository = new PaymentRepository();
