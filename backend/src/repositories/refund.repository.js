import { BaseRepository } from './base.repository.js';
import { Refund, Booking, Payment, User } from '../models/index.js';

export class RefundRepository extends BaseRepository {
  constructor() {
    super(Refund);
  }

  async listByUser(userId, { page = 1, limit = 20 } = {}) {
    const offset = (page - 1) * limit;
    const { rows, count } = await this.model.findAndCountAll({
      where: { requestedBy: userId },
      include: [
        { model: Booking, as: 'booking', attributes: ['id', 'bookingReference', 'status', 'totalAmountMinor', 'currency'] },
        { model: Payment, as: 'payment', attributes: ['id', 'paymentReference', 'status', 'provider'] }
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

  async listAllAdmin({ status = null, page = 1, limit = 25 } = {}) {
    const where = {};
    if (status) where.status = status;

    const offset = (page - 1) * limit;
    const { rows, count } = await this.model.findAndCountAll({
      where,
      include: [
        { model: User, as: 'requester', attributes: ['id', 'fullName', 'email'] },
        { model: Booking, as: 'booking', attributes: ['id', 'bookingReference', 'status'] },
        { model: Payment, as: 'payment', attributes: ['id', 'paymentReference', 'provider', 'status'] }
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

export const refundRepository = new RefundRepository();
