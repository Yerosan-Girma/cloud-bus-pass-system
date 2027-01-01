import { literal } from 'sequelize';
import { BaseRepository } from './base.repository.js';
import { Route, Station, BusOperator, FareRule, FareVersion } from '../models/index.js';

export class RouteRepository extends BaseRepository {
  constructor() {
    super(Route);
  }

  async findByIdWithStations(id) {
    return this.model.findByPk(id, {
      include: [
        { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
        { model: Station, as: 'originStation' },
        { model: Station, as: 'destinationStation' },
        {
          model: FareRule,
          as: 'fareRules',
          where: { isActive: true },
          required: false,
          include: [
            {
              model: FareVersion,
              as: 'versions',
              where: { effectiveTo: null },
              required: false
            }
          ]
        }
      ]
    });
  }

  async listByOperator(operatorIds) {
    const where = operatorIds ? { operatorId: operatorIds } : {};
    return this.model.findAll({
      where,
      include: [
        { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
        { model: Station, as: 'originStation' },
        { model: Station, as: 'destinationStation' }
      ],
      order: [['createdAt', 'DESC']]
    });
  }

  async listPopularRoutes(limit = 6) {
    return this.model.findAll({
      where: { isActive: true },
      attributes: { include: [[literal(`(
        SELECT COUNT(*) FROM bookings b JOIN trips t ON b.trip_id = t.id
        WHERE t.route_id = "Route"."id" AND b.status = 'CONFIRMED'
      )`), 'confirmedCount']] },
      limit,
      include: [
        { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
        { model: Station, as: 'originStation' },
        { model: Station, as: 'destinationStation' },
        {
          model: FareRule,
          as: 'fareRules',
          where: { isActive: true },
          required: false,
          include: [
            {
              model: FareVersion,
              as: 'versions',
              where: { effectiveTo: null },
              required: false
            }
          ]
        }
      ],
      order: [[literal('"confirmedCount"'), 'DESC'], ['createdAt', 'ASC']]
    });
  }
}

export const routeRepository = new RouteRepository();
