import { Op } from 'sequelize';
import { BaseRepository } from './base.repository.js';
import {
  Trip,
  TripSeat,
  Route,
  Station,
  Bus,
  BusOperator,
  FareRule,
  FareVersion,
  Booking,
  BookingSeat,
  Ticket,
  User,
  OperatorStaff
} from '../models/index.js';
import { TRIP_STATUS, SEAT_STATUS, BOOKING_STATUS } from '../constants/index.js';

export class TripRepository extends BaseRepository {
  constructor() {
    super(Trip);
  }

  async findOverlappingTrip({ busId, inspectorUserId, departureTime, arrivalTime, excludeTripId = null }, { transaction = null } = {}) {
    // Serialize scheduling across concurrent creates/updates even before a trip exists.
    if (transaction) {
      await Bus.findByPk(busId, { transaction, lock: transaction.LOCK.UPDATE });
      if (inspectorUserId) await User.findByPk(inspectorUserId, { transaction, lock: transaction.LOCK.UPDATE });
    }
    const where = {
      [Op.or]: inspectorUserId ? [{ busId }, { inspectorUserId }] : [{ busId }],
      status: { [Op.ne]: TRIP_STATUS.CANCELLED },
      departureTime: { [Op.lt]: new Date(arrivalTime) },
      arrivalTime: { [Op.gt]: new Date(departureTime) }
    };
    if (excludeTripId) {
      where.id = { [Op.ne]: excludeTripId };
    }
    return this.model.findOne({ where, transaction });
  }

  async createWithSeats(tripData, busSeats, { transaction }) {
    const activeSeats = busSeats.filter((s) => s.isActive !== false);
    const trip = await this.model.create(
      {
        ...tripData,
        availableSeats: activeSeats.length
      },
      { transaction }
    );

    if (activeSeats.length > 0) {
      await TripSeat.bulkCreate(
        activeSeats.map((seat) => ({
          tripId: trip.id,
          busSeatId: seat.id,
          seatNumber: seat.seatNumber,
          seatType: seat.seatType,
          status: SEAT_STATUS.AVAILABLE,
          version: 0
        })),
        { transaction }
      );
    }

    return trip;
  }

  async findDetailsById(tripId, { transaction = null } = {}) {
    return this.model.findByPk(tripId, {
      transaction,
      include: [
        { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code', 'contactPhone'] },
        { model: Bus, as: 'bus', attributes: ['id', 'plateNumber', 'model', 'seatLayoutType', 'totalSeats', 'amenities'] },
        { model: User, as: 'inspector', attributes: ['id', 'fullName', 'email'] },
        {
          model: Route,
          as: 'route',
          include: [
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
        }
      ]
    });
  }

  async getSeatLayout(tripId) {
    const seats = await TripSeat.findAll({
      where: { tripId },
      order: [['seatNumber', 'ASC']]
    });

    const now = Date.now();
    return seats.map((s) => {
      const effectiveStatus =
        s.status === SEAT_STATUS.RESERVED && s.reservedUntil && new Date(s.reservedUntil).getTime() <= now
          ? SEAT_STATUS.AVAILABLE
          : s.status;

      return {
        id: s.id,
        seatNumber: s.seatNumber,
        seatType: s.seatType,
        status: effectiveStatus,
        reservedUntil: effectiveStatus === SEAT_STATUS.RESERVED ? s.reservedUntil : null
      };
    });
  }

  async searchPublic({
    layout, amenities, sortBy,
    routeId = null,
    origin = null,
    destination = null,
    travelDate = null,
    operatorId = null,
    minSeats = 1,
    minPriceMinor = null,
    maxPriceMinor = null,
    departurePeriod = null,
    page = 1,
    limit = 20
  } = {}) {
    const where = {
      status: { [Op.in]: [TRIP_STATUS.SCHEDULED, TRIP_STATUS.BOARDING] },
      availableSeats: { [Op.gte]: Number(minSeats || 1) }
    };

    if (routeId) where.routeId = routeId;


    if (travelDate) {
      let startHour = '00:00:00.000';
      let endHour = '23:59:59.999';
      if (departurePeriod === 'MORNING') {
        endHour = '11:59:59.999';
      } else if (departurePeriod === 'AFTERNOON') {
        startHour = '12:00:00.000';
        endHour = '17:59:59.999';
      } else if (departurePeriod === 'EVENING') {
        startHour = '18:00:00.000';
      }
      const dayStart = new Date(`${travelDate}T${startHour}+03:00`);
      const dayEnd = new Date(`${travelDate}T${endHour}+03:00`);
      if (!Number.isFinite(dayStart.getTime()) || dayEnd < new Date()) {
        return { items: [], meta: { total: 0, page, limit, totalPages: 1 } };
      }
      where.departureTime = { [Op.between]: [new Date(Math.max(Date.now(), dayStart.getTime())), dayEnd] };
    } else {
      where.departureTime = { [Op.gte]: new Date() };
    }

    const originWhere = { isActive: true };
    if (origin) {
      originWhere[Op.or] = [
        { city: { [Op.iLike]: `%${origin}%` } },
        { name: { [Op.iLike]: `%${origin}%` } },
        { code: { [Op.iLike]: `%${origin}%` } }
      ];
    }

    const destWhere = { isActive: true };
    if (destination) {
      destWhere[Op.or] = [
        { city: { [Op.iLike]: `%${destination}%` } },
        { name: { [Op.iLike]: `%${destination}%` } },
        { code: { [Op.iLike]: `%${destination}%` } }
      ];
    }

    const rows = await this.model.findAll({
      where,
      include: [
        { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
        { model: Bus, as: 'bus', attributes: ['id', 'plateNumber', 'model', 'seatLayoutType', 'totalSeats', 'amenities'] },
        {
          model: Route,
          as: 'route',
          required: true,
          include: [
            { model: Station, as: 'originStation', where: originWhere, required: true },
            { model: Station, as: 'destinationStation', where: destWhere, required: true },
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
        }
      ],
      order: [['departureTime', 'ASC']]
    });

    const operators = [...new Map(rows.filter(t => t.operator).map(t => [t.operator.id, {
      id: t.operator.id, name: t.operator.name
    }])).values()];
    const requiredAmenities = amenities?.split(',') || [];
    const filtered = rows.filter((trip) => {
      if (operatorId && trip.operatorId !== operatorId) return false;
      if (layout && trip.bus?.seatLayoutType !== layout) return false;
      if (!requiredAmenities.every(key => trip.bus?.amenities?.[key])) return false;
      if (!travelDate && departurePeriod) {
        const hour = (trip.departureTime.getUTCHours() + 3) % 24;
        if (departurePeriod !== (hour < 12 ? 'MORNING' : hour < 18 ? 'AFTERNOON' : 'EVENING')) return false;
      }
      const fares = (trip.route?.fareRules || []).flatMap((r) => r.versions || []);
      if (fares.length === 0) return minPriceMinor == null && maxPriceMinor == null;
      const minTripFare = Math.min(...fares.map((v) => Number(v.finalFareMinor)));
      if (minPriceMinor != null && minTripFare < Number(minPriceMinor)) return false;
      if (maxPriceMinor != null && minTripFare > Number(maxPriceMinor)) return false;
      return true;
    });

    const fare = t => Math.min(...(t.route?.fareRules || []).flatMap(r =>
      (r.versions || []).map(v => Number(v.finalFareMinor))));
    if (sortBy === 'lowest_price') filtered.sort((a,b) => fare(a) - fare(b));
    if (sortBy === 'shortest_duration') filtered.sort((a,b) =>
      (a.arrivalTime - a.departureTime) - (b.arrivalTime - b.departureTime));
    const total = filtered.length;
    const offset = (page - 1) * limit;
    const paged = filtered.slice(offset, offset + limit);

    return {
      items: paged,
      meta: { operators, total, page, limit, totalPages: Math.ceil(total / limit) || 1 }
    };
  }

  async listByOperator(operatorIds, { status = null } = {}) {
    const where = operatorIds ? { operatorId: operatorIds } : {};
    if (status) where.status = status;
    return this.model.findAll({
      where,
      include: [
        { model: BusOperator, as: 'operator', attributes: ['id', 'name', 'code'] },
        { model: Bus, as: 'bus', attributes: ['id', 'plateNumber', 'model', 'totalSeats'] },
        { model: User, as: 'inspector', attributes: ['id', 'fullName', 'email'] },
        {
          model: Route,
          as: 'route',
          include: [
            { model: Station, as: 'originStation' },
            { model: Station, as: 'destinationStation' }
          ]
        }
      ],
      order: [['departureTime', 'ASC']]
    });
  }

  async listByInspector(inspectorUserId) {
    const staffLinks = await OperatorStaff.findAll({
      where: { userId: inspectorUserId, isActive: true },
      attributes: ['operatorId']
    });
    const operatorIds = staffLinks.map((s) => s.operatorId).filter(Boolean);
    const scopeFilter =
      operatorIds.length > 0
        ? { [Op.or]: [{ inspectorUserId }, { operatorId: { [Op.in]: operatorIds } }] }
        : { inspectorUserId };

    return this.model.findAll({
      where: {
        ...scopeFilter,
        status: { [Op.ne]: TRIP_STATUS.CANCELLED }
      },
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
      ],
      order: [['departureTime', 'ASC']]
    });
  }

  async getManifest(tripId) {
    return Booking.findAll({
      where: {
        tripId,
        status: BOOKING_STATUS.CONFIRMED
      },
      attributes: ['id', 'bookingReference', 'passengerName', 'passengerPhone', 'passengerEmail', 'seatCount', 'totalAmountMinor', 'currency', 'confirmedAt'],
      include: [
        { model: BookingSeat, as: 'bookingSeats', attributes: ['seatNumber', 'unitFareMinor', 'travelerName', 'travelerPhone'] },
        { model: Ticket, as: 'tickets', attributes: ['id', 'ticketReference', 'seatNumber', 'status', 'usedAt'] }
      ],
      order: [['confirmedAt', 'ASC']]
    });
  }
}

export const tripRepository = new TripRepository();
