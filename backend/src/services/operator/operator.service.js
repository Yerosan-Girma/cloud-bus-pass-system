import { Op } from 'sequelize';
import {
  sequelize,
  Booking,
  Notification,
  BookingSeat,
  TripSeat,
  User,
  Payment,
  Refund,
  Ticket
} from '../../models/index.js';
import { operatorRepository } from '../../repositories/operator.repository.js';
import { busRepository } from '../../repositories/bus.repository.js';
import { stationRepository } from '../../repositories/station.repository.js';
import { routeRepository } from '../../repositories/route.repository.js';
import { tripRepository } from '../../repositories/trip.repository.js';
import { auditLogRepository } from '../../repositories/auditLog.repository.js';
import { outboxRepository } from '../../repositories/outbox.repository.js';
import { ApiError } from '../../utils/ApiError.js';
import { generateId } from '../../utils/generateId.js';
import {
  HTTP_STATUS,
  USER_ROLES,
  TRIP_STATUS,
  BOOKING_STATUS,
  TICKET_STATUS,
  REFUND_STATUS,
  BUS_STATUS
} from '../../constants/index.js';

export function buildSeatLayout(layoutType = 'STANDARD_2X2', totalSeats = 40) {
  const cols = layoutType === 'VIP_2X1' ? ['A', 'B', 'C'] : layoutType === 'MINIBUS' ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];
  const seats = [];
  let row = 1;
  while (seats.length < totalSeats) {
    for (let colIdx = 0; colIdx < cols.length && seats.length < totalSeats; colIdx += 1) {
      seats.push({
        seatNumber: `${row}${cols[colIdx]}`,
        rowIndex: row,
        columnIndex: colIdx + 1,
        seatType: layoutType === 'VIP_2X1' ? 'VIP' : 'REGULAR',
        isActive: true
      });
    }
    row += 1;
  }
  return seats;
}

export class OperatorService {
  constructor({
    operators = operatorRepository,
    buses = busRepository,
    stations = stationRepository,
    routes = routeRepository,
    trips = tripRepository,
    auditLogs = auditLogRepository,
    outbox = outboxRepository
  } = {}) {
    this.operators = operators;
    this.buses = buses;
    this.stations = stations;
    this.routes = routes;
    this.trips = trips;
    this.auditLogs = auditLogs;
    this.outbox = outbox;
  }

  async resolvePrimaryOperatorId(user, requestedOperatorId = null) {
    if (user.role === USER_ROLES.ADMIN) {
      if (requestedOperatorId) {
        const op = await this.operators.findByPk(requestedOperatorId);
        if (!op) throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Bus operator not found', { code: 'OPERATOR_NOT_FOUND' });
        return op.id;
      }
      const list = await this.operators.listPaginated({ limit: 1 });
      if (!list.items.length) {
        throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'No bus operators exist', { code: 'OPERATOR_NOT_FOUND' });
      }
      return list.items[0].id;
    }

    const userOps = await this.operators.findForUser(user.id);
    if (userOps.length === 0) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'No bus operator assigned to this account', {
        code: 'OPERATOR_SCOPE_FORBIDDEN'
      });
    }

    if (requestedOperatorId) {
      const match = userOps.find((op) => op.id === requestedOperatorId);
      if (!match) {
        throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Access denied for this bus operator', {
          code: 'OPERATOR_SCOPE_FORBIDDEN'
        });
      }
      return match.id;
    }

    return userOps[0].id;
  }

  async assertOperatorAccess(user, operatorId) {
    if (user.role === USER_ROLES.ADMIN) return;
    const ops = await this.operators.findForUser(user.id);
    if (!ops.some((op) => op.id === operatorId)) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Operator resource belongs to another organization', {
        code: 'OPERATOR_SCOPE_FORBIDDEN'
      });
    }
  }

  // --- Admin Operator Management ---
  async listOperators(filters) {
    return this.operators.listPaginated(filters);
  }

  async createOperator(payload, actorContext) {
    const owner = payload.ownerUserId
      ? await User.findByPk(payload.ownerUserId)
      : await User.findOne({ where: { email: String(payload.ownerEmail).trim().toLowerCase() } });
    if (!owner) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Owner user not found', { code: 'USER_NOT_FOUND' });
    }

    const { ownerEmail: _ignored, ...opFields } = payload;

    return sequelize.transaction(async (transaction) => {
      if (owner.role === USER_ROLES.PASSENGER) {
        await owner.update({ role: USER_ROLES.OPERATOR }, { transaction });
      }
      const op = await this.operators.create(
        {
          ...opFields,
          ownerUserId: owner.id,
          code: String(payload.code).trim().toUpperCase()
        },
        { transaction }
      );
      await this.auditLogs.record(
        {
          actorUserId: actorContext.userId,
          actorRole: actorContext.role,
          action: 'OPERATOR_CREATED',
          entityType: 'BusOperator',
          entityId: op.id,
          afterState: { name: op.name, code: op.code, ownerUserId: op.ownerUserId },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );
      return op;
    });
  }

  async updateOperator(operatorId, updates, actorContext) {
    const op = await this.operators.findByPk(operatorId);
    if (!op) throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Operator not found', { code: 'OPERATOR_NOT_FOUND' });

    const before = { status: op.status, name: op.name };
    await op.update(updates);
    await this.auditLogs.record({
      actorUserId: actorContext.userId,
      actorRole: actorContext.role,
      action: 'OPERATOR_UPDATED',
      entityType: 'BusOperator',
      entityId: op.id,
      beforeState: before,
      afterState: updates,
      correlationId: actorContext.correlationId
    });
    return op;
  }

  async getMyOperators(user) {
    return this.operators.findForUser(user.id);
  }

  async listStaff(user, requestedOperatorId) {
    const operatorId = await this.resolvePrimaryOperatorId(user, requestedOperatorId);
    return this.operators.listStaff(operatorId);
  }

  async assignStaff(user, { operatorId: reqOpId, userId, email, staffRole, isActive = true }, _actorContext) {
    const operatorId = await this.resolvePrimaryOperatorId(user, reqOpId);
    const staffUser = userId
      ? await User.findByPk(userId)
      : await User.findOne({ where: { email: String(email).trim().toLowerCase() } });
    if (!staffUser) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Staff user not found with that email or ID', {
        code: 'USER_NOT_FOUND'
      });
    }
    if (staffRole === 'INSPECTOR' && staffUser.role === USER_ROLES.PASSENGER) {
      throw new ApiError(
        HTTP_STATUS.BAD_REQUEST,
        'User must first be assigned the INSPECTOR or OPERATOR role by an administrator before serving as an inspector',
        { code: 'INVALID_STAFF_ROLE' }
      );
    }
    return this.operators.upsertStaff({ operatorId, userId: staffUser.id, staffRole, isActive });
  }

  // --- Stations ---
  async listStations(filters) {
    return this.stations.listActive(filters);
  }

  async createStation(payload, actorContext) {
    const code = String(payload.code).trim().toUpperCase();
    const existing = await this.stations.findByCode(code);
    if (existing) {
      throw new ApiError(HTTP_STATUS.CONFLICT, 'Station code already exists', {
        code: 'STATION_CODE_EXISTS'
      });
    }
    const station = await this.stations.create({ ...payload, code });
    await this.auditLogs.record({
      actorUserId: actorContext.userId,
      actorRole: actorContext.role,
      action: 'STATION_CREATED',
      entityType: 'Station',
      entityId: station.id,
      afterState: { name: station.name, city: station.city, code: station.code },
      correlationId: actorContext.correlationId
    });
    return station;
  }

  async updateStation(stationId, updates, actorContext) {
    const station = await this.stations.findByPk(stationId);
    if (!station) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Station not found', { code: 'STATION_NOT_FOUND' });
    }
    await station.update(updates);
    await this.auditLogs.record({
      actorUserId: actorContext.userId,
      actorRole: actorContext.role,
      action: 'STATION_UPDATED',
      entityType: 'Station',
      entityId: station.id,
      afterState: updates,
      correlationId: actorContext.correlationId
    });
    return station;
  }

  // --- Buses & Seat Layouts ---
  async listBuses(user, requestedOperatorId = null) {
    if (user.role === USER_ROLES.ADMIN && !requestedOperatorId) {
      return this.buses.model.findAll({ order: [['createdAt', 'DESC']] });
    }
    const operatorId = await this.resolvePrimaryOperatorId(user, requestedOperatorId);
    return this.buses.listByOperator([operatorId]);
  }

  async createBus(user, payload, actorContext) {
    const operatorId = await this.resolvePrimaryOperatorId(user, payload.operatorId);
    const plate = String(payload.plateNumber).trim().toUpperCase();
    const existing = await this.buses.findByPlate(plate);
    if (existing) {
      throw new ApiError(HTTP_STATUS.CONFLICT, 'A bus with this plate number already exists', {
        code: 'BUS_PLATE_EXISTS'
      });
    }

    const seats = Array.isArray(payload.seats) && payload.seats.length > 0
      ? payload.seats
      : buildSeatLayout(payload.seatLayoutType || 'STANDARD_2X2', payload.totalSeats);

    return sequelize.transaction(async (transaction) => {
      const bus = await this.buses.createWithSeats(
        {
          operatorId,
          plateNumber: plate,
          model: payload.model,
          seatLayoutType: payload.seatLayoutType || 'STANDARD_2X2',
          totalSeats: seats.filter((s) => s.isActive !== false).length,
          amenities: payload.amenities || {},
          imageS3Key: payload.imageS3Key || null,
          status: payload.status || BUS_STATUS.ACTIVE
        },
        seats,
        { transaction }
      );

      await this.auditLogs.record(
        {
          actorUserId: actorContext.userId,
          actorRole: actorContext.role,
          action: 'BUS_CREATED',
          entityType: 'Bus',
          entityId: bus.id,
          afterState: { operatorId, plateNumber: plate, totalSeats: bus.totalSeats },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );

      return bus;
    });
  }

  async updateBus(user, busId, updates, actorContext) {
    const bus = await this.buses.findByPk(busId);
    if (!bus) throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Bus not found', { code: 'BUS_NOT_FOUND' });
    await this.assertOperatorAccess(user, bus.operatorId);

    const allowed = {};
    if (updates.model !== undefined) allowed.model = updates.model;
    if (updates.amenities !== undefined) allowed.amenities = updates.amenities;
    if (updates.status !== undefined) allowed.status = updates.status;
    if (updates.imageS3Key !== undefined) allowed.imageS3Key = updates.imageS3Key;

    await sequelize.transaction(async transaction => {
      await bus.reload({ transaction, lock: transaction.LOCK.UPDATE });
      if (allowed.status && allowed.status !== BUS_STATUS.ACTIVE) {
        await this.ensureBusIdle(busId, transaction);
      }
      await bus.update(allowed, { transaction });
      await this.auditLogs.record({
        actorUserId: actorContext.userId,
        actorRole: actorContext.role,
        action: 'BUS_UPDATED',
        entityType: 'Bus',
        entityId: bus.id,
        afterState: allowed,
        correlationId: actorContext.correlationId
      }, { transaction });
    });
    return this.buses.findByIdWithSeats(bus.id);
  }

  async ensureBusIdle(busId, transaction) {
    const active = await this.trips.model.count({
      where: {
        busId,
        status: [TRIP_STATUS.SCHEDULED, TRIP_STATUS.BOARDING, TRIP_STATUS.DEPARTED]
      },
      transaction
    });
    if (active) throw new ApiError(409, 'Finish or cancel active trips before changing the bus', {
      code: 'BUS_HAS_ACTIVE_TRIPS'
    });
  }

  async configureBusSeats(user, busId, seatsPayload, actorContext) {
    const bus = await this.buses.findByPk(busId);
    if (!bus) throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Bus not found', { code: 'BUS_NOT_FOUND' });
    await this.assertOperatorAccess(user, bus.operatorId);

    return sequelize.transaction(async (transaction) => {
      await bus.reload({ transaction, lock: transaction.LOCK.UPDATE });
      await this.ensureBusIdle(busId, transaction);
      const seats = await this.buses.replaceSeats(bus.id, seatsPayload, { transaction });
      await this.auditLogs.record(
        {
          actorUserId: actorContext.userId,
          actorRole: actorContext.role,
          action: 'BUS_SEATS_UPDATED',
          entityType: 'Bus',
          entityId: bus.id,
          afterState: { seatCount: seats.length },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );
      return this.buses.findByIdWithSeats(bus.id, { transaction });
    });
  }

  // --- Routes ---
  async listRoutes(user, requestedOperatorId = null) {
    if (user.role === USER_ROLES.ADMIN && !requestedOperatorId) {
      return this.routes.listByOperator(null);
    }
    const operatorId = await this.resolvePrimaryOperatorId(user, requestedOperatorId);
    return this.routes.listByOperator([operatorId]);
  }

  async createRoute(user, payload, actorContext) {
    const operatorId = await this.resolvePrimaryOperatorId(user, payload.operatorId);
    if (payload.originStationId === payload.destinationStationId) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Origin and destination stations must differ', {
        code: 'SAME_ORIGIN_DESTINATION'
      });
    }

    const [origin, dest] = await Promise.all([
      this.stations.findByPk(payload.originStationId),
      this.stations.findByPk(payload.destinationStationId)
    ]);
    if (!origin || !dest) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Origin or destination station not found', {
        code: 'STATION_NOT_FOUND'
      });
    }

    const route = await this.routes.create({
      operatorId,
      originStationId: payload.originStationId,
      destinationStationId: payload.destinationStationId,
      routeCode: String(payload.routeCode).trim().toUpperCase(),
      name: payload.name,
      distanceKm: payload.distanceKm,
      estimatedDurationMinutes: payload.estimatedDurationMinutes,
      isActive: payload.isActive ?? true
    });

    await this.auditLogs.record({
      actorUserId: actorContext.userId,
      actorRole: actorContext.role,
      action: 'ROUTE_CREATED',
      entityType: 'Route',
      entityId: route.id,
      afterState: { routeCode: route.routeCode, name: route.name },
      correlationId: actorContext.correlationId
    });

    return this.routes.findByIdWithStations(route.id);
  }

  async updateRoute(user, routeId, updates, actorContext) {
    const route = await this.routes.findByPk(routeId);
    if (!route) throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Route not found', { code: 'ROUTE_NOT_FOUND' });
    await this.assertOperatorAccess(user, route.operatorId);
    await route.update(updates);
    return this.routes.findByIdWithStations(route.id);
  }

  // --- Trips & Manifest ---
  async listOperatorTrips(user, { operatorId: reqOpId, status = null } = {}) {
    if (user.role === USER_ROLES.ADMIN && !reqOpId) {
      return this.trips.listByOperator(null, { status });
    }
    const operatorId = await this.resolvePrimaryOperatorId(user, reqOpId);
    return this.trips.listByOperator([operatorId], { status });
  }

  async scheduleTrip(user, payload, actorContext) {
    const operatorId = await this.resolvePrimaryOperatorId(user, payload.operatorId);
    const departure = new Date(payload.departureTime);
    const arrival = new Date(payload.arrivalTime);

    if (Number.isNaN(departure.getTime()) || Number.isNaN(arrival.getTime()) || arrival <= departure) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Arrival time must be after departure time', {
        code: 'INVALID_TRIP_TIMES'
      });
    }

    const [route, bus] = await Promise.all([
      this.routes.findByPk(payload.routeId),
      this.buses.findByIdWithSeats(payload.busId)
    ]);

    if (!route || route.operatorId !== operatorId) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Route not found for this operator', {
        code: 'ROUTE_NOT_FOUND'
      });
    }
    if (!bus || bus.operatorId !== operatorId) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Bus not found for this operator', {
        code: 'BUS_NOT_FOUND'
      });
    }
    if (bus.status !== BUS_STATUS.ACTIVE) {
      throw new ApiError(HTTP_STATUS.CONFLICT, 'Cannot assign a bus that is not ACTIVE', {
        code: 'BUS_INACTIVE'
      });
    }
    if (!bus.seats || bus.seats.length === 0) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Bus has no configured seats', {
        code: 'BUS_NO_SEATS'
      });
    }

    if (payload.inspectorUserId) {
      const inspector = await User.findByPk(payload.inspectorUserId);
      if (!inspector || inspector.role !== USER_ROLES.INSPECTOR || inspector.status !== 'ACTIVE') {
        throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Assigned inspector must have INSPECTOR role', {
          code: 'INVALID_INSPECTOR'
        });
      }
    }

    const createdTripId = await sequelize.transaction(async (transaction) => {
      const overlap = await this.trips.findOverlappingTrip(
        { busId: bus.id, inspectorUserId: payload.inspectorUserId, departureTime: departure, arrivalTime: arrival },
        { transaction }
      );
      if (overlap) {
        throw new ApiError(
          HTTP_STATUS.CONFLICT,
          'Bus or inspector already scheduled in this time window',
          { code: 'TRIP_SCHEDULE_OVERLAP' }
        );
      }

      // Read status and layout again after acquiring the scheduling lock.
      const currentBus = await this.buses.findByIdWithSeats(bus.id, { transaction });
      if (currentBus.status !== BUS_STATUS.ACTIVE || !currentBus.seats.some(seat => seat.isActive)) {
        throw new ApiError(409, 'The selected bus is no longer available');
      }
      const trip = await this.trips.createWithSeats(
        {
          operatorId,
          routeId: route.id,
          busId: bus.id,
          inspectorUserId: payload.inspectorUserId || null,
          departureTime: departure,
          arrivalTime: arrival,
          status: TRIP_STATUS.SCHEDULED
        },
        currentBus.seats,
        { transaction }
      );

      await this.auditLogs.record(
        {
          actorUserId: actorContext.userId,
          actorRole: actorContext.role,
          action: 'TRIP_SCHEDULED',
          entityType: 'Trip',
          entityId: trip.id,
          afterState: {
            routeId: route.id,
            busId: bus.id,
            departureTime: departure.toISOString(),
            arrivalTime: arrival.toISOString()
          },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );

      return trip.id;
    });

    return this.trips.findDetailsById(createdTripId);
  }

  async updateTrip(user, tripId, updates, actorContext) {
    const trip = await this.trips.findByPk(tripId);
    if (!trip) throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Trip not found', { code: 'TRIP_NOT_FOUND' });
    await this.assertOperatorAccess(user, trip.operatorId);

    if (updates.status === TRIP_STATUS.CANCELLED) {
      throw new ApiError(409, 'Use trip cancellation to notify passengers and process refunds');
    }
    if (updates.busId && updates.busId !== trip.busId) {
      throw new ApiError(409, 'Create a new schedule when changing the bus and its seat layout');
    }
    if (updates.inspectorUserId) {
      const inspector = await User.findByPk(updates.inspectorUserId);
      if (inspector?.role !== USER_ROLES.INSPECTOR || inspector.status !== 'ACTIVE') {
        throw new ApiError(400, 'Select an active inspector');
      }
    }
    const confirmedCount = await Booking.count({
      where: { tripId: trip.id, status: BOOKING_STATUS.CONFIRMED }
    });

    if (
      confirmedCount > 0 &&
      (updates.busId || updates.routeId || updates.departureTime || updates.arrivalTime)
    ) {
      throw new ApiError(
        HTTP_STATUS.CONFLICT,
        'Cannot change bus, route, or schedule times on a trip with confirmed bookings',
        { code: 'CONFIRMED_BOOKINGS_EXIST' }
      );
    }

    const nextDeparture = updates.departureTime ? new Date(updates.departureTime) : trip.departureTime;
    const nextArrival = updates.arrivalTime ? new Date(updates.arrivalTime) : trip.arrivalTime;
    const nextBusId = updates.busId || trip.busId;

    if (nextArrival <= nextDeparture) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Arrival time must be after departure time', {
        code: 'INVALID_TRIP_TIMES'
      });
    }

    return sequelize.transaction(async (transaction) => {
      const priorUpdate = trip.updatedAt.getTime();
      await trip.reload({ transaction, lock: transaction.LOCK.UPDATE });
      if (trip.updatedAt.getTime() !== priorUpdate || trip.status === TRIP_STATUS.CANCELLED) {
        throw new ApiError(409, 'This schedule changed. Refresh before editing.');
      }
      const next = { SCHEDULED: ['BOARDING', 'DEPARTED'], BOARDING: ['DEPARTED'], DEPARTED: ['COMPLETED'] };
      if (trip.status === TRIP_STATUS.COMPLETED ||
          (updates.status && updates.status !== trip.status && !next[trip.status]?.includes(updates.status))) {
        throw new ApiError(409, 'Invalid trip status change');
      }
      if (updates.status === TRIP_STATUS.DEPARTED && nextDeparture > new Date()) {
        throw new ApiError(409, 'Wait until scheduled departure before marking this trip departed');
      }
      if ((updates.departureTime || updates.arrivalTime) && await Booking.count({
        where: { tripId, status: [BOOKING_STATUS.PENDING_PAYMENT, BOOKING_STATUS.CONFIRMED] }, transaction
      })) throw new ApiError(409, 'Cannot move a trip with active reservations');
      if (updates.busId || updates.departureTime || updates.arrivalTime || updates.inspectorUserId) {
        const overlap = await this.trips.findOverlappingTrip(
          {
            busId: nextBusId,
            inspectorUserId: updates.inspectorUserId === undefined ? trip.inspectorUserId : updates.inspectorUserId,
            departureTime: nextDeparture,
            arrivalTime: nextArrival,
            excludeTripId: trip.id
          },
          { transaction }
        );
        if (overlap) {
          throw new ApiError(
            HTTP_STATUS.CONFLICT,
            'Updated schedule overlaps an assigned bus or inspector',
            { code: 'TRIP_SCHEDULE_OVERLAP' }
          );
        }
      }

      await trip.update(
        {
          ...(updates.status ? { status: updates.status } : {}),
          ...(updates.inspectorUserId !== undefined ? { inspectorUserId: updates.inspectorUserId } : {}),
          departureTime: nextDeparture,
          arrivalTime: nextArrival,
          busId: nextBusId
        },
        { transaction }
      );

      await this.auditLogs.record(
        {
          actorUserId: actorContext.userId,
          actorRole: actorContext.role,
          action: 'TRIP_UPDATED',
          entityType: 'Trip',
          entityId: trip.id,
          afterState: updates,
          correlationId: actorContext.correlationId
        },
        { transaction }
      );
    });

    return this.trips.findDetailsById(trip.id);
  }

  async cancelTrip(user, tripId, reason, actorContext) {
    const trip = await this.trips.findByPk(tripId);
    if (!trip) throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Trip not found', { code: 'TRIP_NOT_FOUND' });
    await this.assertOperatorAccess(user, trip.operatorId);

    if ([TRIP_STATUS.DEPARTED, TRIP_STATUS.COMPLETED, TRIP_STATUS.CANCELLED].includes(trip.status)) {
      throw new ApiError(
        HTTP_STATUS.CONFLICT,
        `Cannot cancel trip in status ${trip.status}`,
        { code: 'INVALID_TRIP_STATE' }
      );
    }

    return sequelize.transaction(async (transaction) => {
      await trip.reload({ transaction, lock: transaction.LOCK.UPDATE });
      if (![TRIP_STATUS.SCHEDULED, TRIP_STATUS.BOARDING].includes(trip.status)) {
        throw new ApiError(409, 'Trip is no longer open for cancellation');
      }
      await trip.update(
        { status: TRIP_STATUS.CANCELLED, cancellationReason: reason, availableSeats: 0 },
        { transaction }
      );

      const affectedBookings = await Booking.findAll({
        where: {
          tripId: trip.id,
          status: { [Op.in]: [BOOKING_STATUS.PENDING_PAYMENT, BOOKING_STATUS.CONFIRMED] }
        },
        transaction, lock: transaction.LOCK.UPDATE
      });

      for (const booking of affectedBookings) {
        await Notification.create({
          userId: booking.userId, eventType: 'TRIP_CANCELLED', title: 'Trip cancelled',
          message: booking.bookingReference + ' was cancelled. ' + reason,
          metadata: { tripId, bookingId: booking.id }
        }, { transaction });
        await this.outbox.enqueue({
          aggregateType: 'Booking', aggregateId: booking.id, eventType: 'TRIP_CANCELLED',
          payload: { userId: booking.userId, tripId, bookingId: booking.id }
        }, { transaction });
        if (booking.status === BOOKING_STATUS.PENDING_PAYMENT) {
          await booking.update(
            { status: BOOKING_STATUS.CANCELLED, cancelledAt: new Date() },
            { transaction }
          );
          await BookingSeat.update(
            { isActiveLock: false },
            { where: { bookingId: booking.id }, transaction }
          );
        } else if (booking.status === BOOKING_STATUS.CONFIRMED) {
          await BookingSeat.update({ isActiveLock: false }, { where: { bookingId: booking.id }, transaction });
          await booking.update(
            { status: BOOKING_STATUS.REFUND_PENDING, cancelledAt: new Date() },
            { transaction }
          );
          await Ticket.update(
            { status: TICKET_STATUS.REVOKED, revokedAt: new Date() },
            { where: { bookingId: booking.id, status: { [Op.ne]: TICKET_STATUS.REVOKED } }, transaction }
          );
          const succeededPayment = await Payment.findOne({
            where: { bookingId: booking.id, status: 'SUCCEEDED' },
            transaction
          });
          if (succeededPayment) {
            await Refund.create(
              {
                refundReference: generateId('rfd'),
                bookingId: booking.id,
                paymentId: succeededPayment.id,
                requestedBy: booking.userId,
                amountMinor: booking.totalAmountMinor,
                currency: booking.currency,
                reason: `Trip cancelled: ${reason}`.slice(0, 500),
                status: REFUND_STATUS.APPROVED
              },
              { transaction }
            );
          }
        }
      }

      await TripSeat.update(
        { status: 'BLOCKED', reservedByBookingId: null, reservedUntil: null },
        { where: { tripId: trip.id }, transaction }
      );

      await this.outbox.enqueue(
        {
          aggregateType: 'Trip',
          aggregateId: trip.id,
          eventType: 'TRIP_CANCELLED',
          payload: {
            tripId: trip.id,
            operatorId: trip.operatorId,
            reason,
            affectedBookingCount: affectedBookings.length
          },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );

      await this.auditLogs.record(
        {
          actorUserId: actorContext.userId,
          actorRole: actorContext.role,
          action: 'TRIP_CANCELLED',
          entityType: 'Trip',
          entityId: trip.id,
          afterState: { reason, affectedBookingCount: affectedBookings.length },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );
    });

    return this.trips.findDetailsById(trip.id);
  }

  async getTripBookings(user, tripId) {
    const trip = await this.trips.findByPk(tripId);
    if (!trip) throw new ApiError(404, 'Trip not found');
    await this.assertOperatorAccess(user, trip.operatorId);
    return Booking.findAll({
      where: { tripId },
      attributes: ['id','bookingReference','passengerName','totalAmountMinor','currency','status','createdAt'],
      include: [
        { model: BookingSeat, as: 'bookingSeats', attributes: ['seatNumber','travelerName'] },
        { model: Payment, as: 'payments', attributes: ['status','createdAt'] }
      ],
      order: [['createdAt', 'DESC']]
    });
  }

  async getPassengerManifest(user, tripId) {
    const trip = await this.trips.findByPk(tripId);
    if (!trip) throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Trip not found', { code: 'TRIP_NOT_FOUND' });

    if (user.role === USER_ROLES.OPERATOR) {
      await this.assertOperatorAccess(user, trip.operatorId);
    } else if (user.role === USER_ROLES.INSPECTOR) {
      const ops = await this.operators.findForUser(user.id);
      if (trip.inspectorUserId !== user.id && !ops.some((op) => op.id === trip.operatorId)) {
        throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Inspector not authorized for this trip manifest', {
          code: 'INSPECTOR_SCOPE_FORBIDDEN'
        });
      }
    } else if (user.role !== USER_ROLES.ADMIN) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Insufficient role permissions', { code: 'FORBIDDEN' });
    }

    const bookings = await this.trips.getManifest(tripId);
    return { tripId, passengerBookings: bookings };
  }

  async getRevenueReport(user, requestedOperatorId = null) {
    const operatorId = await this.resolvePrimaryOperatorId(user, requestedOperatorId);
    const trips = await this.trips.model.findAll({
      where: { operatorId },
      attributes: ['id']
    });
    const tripIds = trips.map((t) => t.id);
    if (tripIds.length === 0) {
      return {
        operatorId,
        confirmedBookings: 0,
        totalSeatsSold: 0,
        totalRevenueMinor: 0,
        currency: 'ETB',
        dailyTrend: [],
        routeBreakdown: []
      };
    }

    const { Route, Station } = Booking.sequelize.models;
    const confirmedBookings = await Booking.findAll({
      where: { tripId: tripIds, status: BOOKING_STATUS.CONFIRMED },
      attributes: ['tripId', 'seatCount', 'totalAmountMinor', 'currency', 'confirmedAt', 'createdAt'],
      include: [
        {
          model: this.trips.model,
          as: 'trip',
          attributes: ['id', 'routeId'],
          include: [
            {
              model: Route,
              as: 'route',
              attributes: ['id', 'name', 'routeCode'],
              include: [
                { model: Station, as: 'originStation', attributes: ['city', 'code'] },
                { model: Station, as: 'destinationStation', attributes: ['city', 'code'] }
              ]
            }
          ]
        }
      ]
    });

    const totalSeatsSold = confirmedBookings.reduce((sum, b) => sum + Number(b.seatCount), 0);
    const totalRevenueMinor = confirmedBookings.reduce((sum, b) => sum + Number(b.totalAmountMinor), 0);

    const dailyMap = new Map();
    const routeMap = new Map();

    for (const b of confirmedBookings) {
      const ts = b.confirmedAt || b.createdAt;
      const dateKey = new Date(ts).toISOString().slice(0, 10);
      const dayEntry = dailyMap.get(dateKey) || {
        date: dateKey,
        name: dateKey.slice(5),
        bookings: 0,
        seats: 0,
        revenueMinor: 0
      };
      dayEntry.bookings += 1;
      dayEntry.seats += Number(b.seatCount || 0);
      dayEntry.revenueMinor += Number(b.totalAmountMinor || 0);
      dailyMap.set(dateKey, dayEntry);

      const route = b.trip?.route;
      if (route?.id) {
        const routeEntry = routeMap.get(route.id) || {
          routeId: route.id,
          routeCode: route.routeCode,
          routeName:
            route.originStation?.city && route.destinationStation?.city
              ? `${route.originStation.city} -> ${route.destinationStation.city}`
              : route.name,
          bookings: 0,
          seats: 0,
          revenueMinor: 0
        };
        routeEntry.bookings += 1;
        routeEntry.seats += Number(b.seatCount || 0);
        routeEntry.revenueMinor += Number(b.totalAmountMinor || 0);
        routeMap.set(route.id, routeEntry);
      }
    }

    const dailyTrend = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    const routeBreakdown = Array.from(routeMap.values()).sort((a, b) => b.revenueMinor - a.revenueMinor);

    return {
      operatorId,
      confirmedBookings: confirmedBookings.length,
      totalSeatsSold,
      totalRevenueMinor,
      currency: confirmedBookings[0]?.currency || 'ETB',
      dailyTrend,
      routeBreakdown
    };
  }
}

export const operatorService = new OperatorService();
