import { Op } from 'sequelize';
import { BaseRepository } from './base.repository.js';
import {
  Booking,
  BookingSeat,
  Trip,
  Route,
  Station,
  Bus,
  BusOperator,
  Payment,
  Ticket,
  Refund,
  User
} from '../models/index.js';
import { BOOKING_STATUS } from '../constants/index.js';

export class BookingRepository extends BaseRepository {
  constructor() {
    super(Booking);
  }

  async findByIdempotencyKey(idempotencyKey, { transaction = null } = {}) {
    return this.model.findOne({ where: { idempotencyKey }, transaction });
  }

  async findByIdWithDetails(bookingId, { transaction = null } = {}) {
    return this.model.findByPk(bookingId, {
      include: [
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email', 'phone'] },
        {
          model: Trip,
          as: 'trip',
          include: [
            { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code', 'contactEmail', 'contactPhone'] },
            { model: Bus, as: 'bus', attributes: ['id', 'plateNumber', 'model', 'seatLayoutType'] },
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
        { model: BookingSeat, as: 'bookingSeats' },
        { model: Payment, as: 'payments' },
        { model: Ticket, as: 'tickets', attributes: { exclude: ['tokenId', 'qrTokenHash'] } },
        { model: Refund, as: 'refunds' }
      ],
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
        {
          model: Trip,
          as: 'trip',
          include: [
            { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
            { model: Bus, as: 'bus', attributes: ['id', 'plateNumber', 'model'] },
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
        { model: BookingSeat, as: 'bookingSeats' },
        { model: Ticket, as: 'tickets', attributes: { exclude: ['tokenId', 'qrTokenHash'] } }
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

  async findExpiredPendingBatch(limit = 50, { transaction }) {
    return this.model.findAll({
      where: {
        status: BOOKING_STATUS.PENDING_PAYMENT,
        expiresAt: { [Op.lte]: new Date() }
      },
      limit,
      order: [['expiresAt', 'ASC']],
      lock: transaction.LOCK.UPDATE,
      skipLocked: true,
      transaction
    });
  }
}

export const bookingRepository = new BookingRepository();
