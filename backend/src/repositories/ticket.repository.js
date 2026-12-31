import { BaseRepository } from './base.repository.js';
import {
  Ticket,
  Booking,
  Trip,
  Route,
  Station,
  Bus,
  BusOperator,
  User,
  TicketValidation
} from '../models/index.js';

export class TicketRepository extends BaseRepository {
  constructor() {
    super(Ticket);
  }

  async findByIdWithDetails(ticketId, { transaction = null } = {}) {
    return this.model.findByPk(ticketId, {
      include: [
        { model: User, as: 'user', attributes: ['id', 'fullName', 'email', 'phone'] },
        {
          model: Booking,
          as: 'booking',
          attributes: ['id', 'bookingReference', 'status', 'totalAmountMinor', 'currency', 'confirmedAt']
        },
        {
          model: Trip,
          as: 'trip',
          include: [
            { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code', 'contactPhone'] },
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
        {
          model: TicketValidation,
          as: 'validations',
          separate: true,
          order: [['validatedAt', 'DESC']],
          limit: 10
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

  async findByReference(ticketReference, { transaction = null, lock = false } = {}) {
    return this.model.findOne({
      where: { ticketReference },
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
        {
          model: Booking,
          as: 'booking',
          attributes: ['id', 'bookingReference', 'status', 'totalAmountMinor', 'currency']
        },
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

  async listValidationsByInspector(inspectorId, { tripId = null, limit = 50 } = {}) {
    const where = { inspectorId };
    if (tripId) where.tripId = tripId;

    return TicketValidation.findAll({
      where,
      include: [
        {
          model: Ticket,
          as: 'ticket',
          attributes: ['id', 'ticketReference', 'seatNumber', 'passengerName', 'status']
        }
      ],
      order: [['validatedAt', 'DESC']],
      limit
    });
  }
}

export const ticketRepository = new TicketRepository();
