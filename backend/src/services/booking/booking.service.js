import { Op, UniqueConstraintError } from 'sequelize';
import {
  sequelize,
  Trip,
  TripSeat,
  Booking,
  BookingSeat,
  Payment,
  Ticket,
  Refund,
  Notification
} from '../../models/index.js';
import { bookingRepository } from '../../repositories/booking.repository.js';
import { idempotencyRepository, hashRequestPayload } from '../../repositories/idempotency.repository.js';
import { auditLogRepository } from '../../repositories/auditLog.repository.js';
import { outboxRepository } from '../../repositories/outbox.repository.js';
import { pricingService } from '../pricing/pricing.service.js';
import { assertValidBookingTransition } from './bookingStateMachine.js';
import { ApiError } from '../../utils/ApiError.js';
import { generateId } from '../../utils/generateId.js';
import {
  HTTP_STATUS,
  USER_ROLES,
  TRIP_STATUS,
  SEAT_STATUS,
  BOOKING_STATUS,
  TICKET_STATUS,
  PAYMENT_STATUS,
  REFUND_STATUS,
  EVENT_TYPES
} from '../../constants/index.js';

const BOOKING_IDEMPOTENCY_SCOPE = 'POST:/api/v1/bookings';

function getHoldMinutes() {
  const mins = Number(process.env.BOOKING_HOLD_MINUTES || 10);
  return Number.isFinite(mins) && mins > 0 ? mins : 10;
}

export class BookingService {
  constructor({
    bookings = bookingRepository,
    idempotency = idempotencyRepository,
    auditLogs = auditLogRepository,
    outbox = outboxRepository,
    pricing = pricingService
  } = {}) {
    this.bookings = bookings;
    this.idempotency = idempotency;
    this.auditLogs = auditLogs;
    this.outbox = outbox;
    this.pricing = pricing;
  }

  /**
   * Release any expired PENDING_PAYMENT reservations associated with the given trip/seats
   * inside the caller's database transaction.
   */
  async releaseExpiredLocksForTrip(tripId, seatRecords, { transaction, correlationId = null } = {}) {
    const now = new Date();
    const expiredBookingIds = new Set();

    for (const seat of seatRecords) {
      if (
        seat.status === SEAT_STATUS.RESERVED &&
        seat.reservedUntil &&
        new Date(seat.reservedUntil).getTime() <= now.getTime()
      ) {
        if (seat.reservedByBookingId) {
          expiredBookingIds.add(seat.reservedByBookingId);
        } else {
          await seat.update(
            { status: SEAT_STATUS.AVAILABLE, reservedByBookingId: null, reservedUntil: null },
            { transaction }
          );
        }
      }
    }

    for (const expiredId of expiredBookingIds) {
      const expiredBooking = await Booking.findByPk(expiredId, {
        lock: transaction.LOCK.UPDATE,
        transaction
      });

      if (expiredBooking && expiredBooking.status === BOOKING_STATUS.PENDING_PAYMENT) {
        await expiredBooking.update({ status: BOOKING_STATUS.EXPIRED }, { transaction });
        await BookingSeat.update(
          { isActiveLock: false },
          { where: { bookingId: expiredBooking.id }, transaction }
        );
        await TripSeat.update(
          { status: SEAT_STATUS.AVAILABLE, reservedByBookingId: null, reservedUntil: null },
          {
            where: {
              tripId,
              reservedByBookingId: expiredBooking.id,
              status: SEAT_STATUS.RESERVED
            },
            transaction
          }
        );
        await this.outbox.enqueue(
          {
            aggregateType: 'Booking',
            aggregateId: expiredBooking.id,
            eventType: EVENT_TYPES.BOOKING_EXPIRED,
            payload: { bookingId: expiredBooking.id, tripId, reason: 'RESERVATION_HOLD_EXPIRED' },
            correlationId
          },
          { transaction }
        );
      } else {
        await BookingSeat.update(
          { isActiveLock: false },
          { where: { bookingId: expiredId }, transaction }
        );
        await TripSeat.update(
          { status: SEAT_STATUS.AVAILABLE, reservedByBookingId: null, reservedUntil: null },
          {
            where: {
              tripId,
              reservedByBookingId: expiredId,
              status: SEAT_STATUS.RESERVED
            },
            transaction
          }
        );
      }
    }
  }

  /**
   * Concurrency-safe seat reservation and booking creation inside a PostgreSQL transaction.
   * Uses SELECT ... FOR UPDATE ordered deterministically + atomic conditional updates + partial unique lock.
   */
  async createBooking(user, payload, actorContext = {}) {
    const uniqueSeatIds = [...new Set(payload.seatIds)].sort();
    const idempotencyKey = payload.idempotencyKey || actorContext.idempotencyKey || null;
    const travelers = new Map(payload.travelers?.map(t => [t.seatId, t]));
    if (payload.travelers && (travelers.size !== uniqueSeatIds.length || uniqueSeatIds.some(id => !travelers.has(id)))) {
      throw new ApiError(400, 'Enter one traveler per selected seat', { code: 'TRAVELER_MISMATCH' });
    }
    const normalizedPayload = {
      userId: user.id,
      tripId: payload.tripId,
      seatIds: uniqueSeatIds,
      travelers: payload.travelers && uniqueSeatIds.map(id => travelers.get(id)),
      passengerName: payload.passengerName,
      passengerPhone: payload.passengerPhone,
      passengerEmail: payload.passengerEmail
    };
    const requestHash = hashRequestPayload(normalizedPayload);

    if (idempotencyKey) {
      const existingRecord = await this.idempotency.findActive(idempotencyKey, BOOKING_IDEMPOTENCY_SCOPE);
      if (existingRecord) {
        if (existingRecord.userId && existingRecord.userId !== user.id) {
          throw new ApiError(HTTP_STATUS.CONFLICT, 'Idempotency key belongs to another user', {
            code: 'IDEMPOTENCY_CONFLICT'
          });
        }
        if (existingRecord.requestHash !== requestHash) {
          throw new ApiError(
            HTTP_STATUS.CONFLICT,
            'Idempotency key reused with a different booking payload',
            { code: 'IDEMPOTENCY_PAYLOAD_MISMATCH' }
          );
        }
        if (existingRecord.responseBody) {
          return { ...existingRecord.responseBody, idempotentReplay: true };
        }
      }

      const existingBooking = await this.bookings.findByIdempotencyKey(idempotencyKey);
      if (existingBooking) {
        const detailed = await this.bookings.findByIdWithDetails(existingBooking.id);
        return { booking: detailed, idempotentReplay: true };
      }
    }

    try {
      const bookingId = await sequelize.transaction(async (transaction) => {
        const trip = await Trip.findByPk(payload.tripId, {
          lock: transaction.LOCK.UPDATE,
          transaction
        });

        if (!trip) {
          throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Trip not found', { code: 'TRIP_NOT_FOUND' });
        }

        if (![TRIP_STATUS.SCHEDULED, TRIP_STATUS.BOARDING].includes(trip.status)) {
          throw new ApiError(
            HTTP_STATUS.CONFLICT,
            `Trip is not open for booking (status: ${trip.status})`,
            { code: 'TRIP_NOT_BOOKABLE' }
          );
        }

        if (new Date(trip.departureTime).getTime() <= Date.now()) {
          throw new ApiError(HTTP_STATUS.CONFLICT, 'Cannot book a trip that has already departed', {
            code: 'TRIP_ALREADY_DEPARTED'
          });
        }

        // Lock requested seats in deterministic ID order to avoid deadlocks under concurrency.
        let lockedSeats = await TripSeat.findAll({
          where: {
            tripId: trip.id,
            id: { [Op.in]: uniqueSeatIds }
          },
          order: [['id', 'ASC']],
          lock: transaction.LOCK.UPDATE,
          transaction
        });

        if (lockedSeats.length !== uniqueSeatIds.length) {
          throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'One or more selected seats do not belong to this trip', {
            code: 'INVALID_TRIP_SEATS'
          });
        }

        await this.releaseExpiredLocksForTrip(trip.id, lockedSeats, {
          transaction,
          correlationId: actorContext.correlationId
        });

        // Re-fetch locked rows cleanly after expired lock cleanup.
        lockedSeats = await TripSeat.findAll({
          where: {
            tripId: trip.id,
            id: { [Op.in]: uniqueSeatIds }
          },
          order: [['id', 'ASC']],
          lock: transaction.LOCK.UPDATE,
          transaction
        });

        const unavailableSeats = lockedSeats.filter((seat) => seat.status !== SEAT_STATUS.AVAILABLE);
        if (unavailableSeats.length > 0) {
          throw new ApiError(
            HTTP_STATUS.CONFLICT,
            `Selected seats are no longer available: ${unavailableSeats.map((s) => s.seatNumber).join(', ')}`,
            {
              code: 'SEAT_UNAVAILABLE',
              errors: unavailableSeats.map((s) => ({
                seatId: s.id,
                seatNumber: s.seatNumber,
                status: s.status
              }))
            }
          );
        }

        // Authoritative server-side pricing from PostgreSQL fare_versions (never trusts client amounts).
        const pricingResult = await this.pricing.calculateTripFare({
          routeId: trip.routeId,
          tripSeats: lockedSeats,
          transaction
        });

        const expiresAt = new Date(Date.now() + getHoldMinutes() * 60_000);
        const booking = await Booking.create(
          {
            bookingReference: generateId('bk'),
            userId: user.id,
            tripId: trip.id,
            fareVersionId: pricingResult.fareVersionId,
            passengerName: payload.passengerName,
            passengerPhone: payload.passengerPhone,
            passengerEmail: payload.passengerEmail,
            seatCount: lockedSeats.length,
            baseAmountMinor: pricingResult.baseAmountMinor,
            discountAmountMinor: pricingResult.discountAmountMinor,
            serviceFeeAmountMinor: pricingResult.serviceFeeAmountMinor,
            totalAmountMinor: pricingResult.totalAmountMinor,
            currency: pricingResult.currency,
            fareSnapshot: pricingResult.fareSnapshot,
            status: BOOKING_STATUS.PENDING_PAYMENT,
            expiresAt,
            idempotencyKey
          },
          { transaction }
        );

        const breakdownMap = new Map(pricingResult.seatBreakdown.map((item) => [item.tripSeatId, item]));
        await BookingSeat.bulkCreate(
          lockedSeats.map((seat) => ({
            bookingId: booking.id,
            tripId: trip.id,
            tripSeatId: seat.id,
            travelerName: travelers.get(seat.id)?.name || payload.passengerName,
            travelerPhone: travelers.get(seat.id)?.phone || payload.passengerPhone,
            seatNumber: seat.seatNumber,
            unitFareMinor: breakdownMap.get(seat.id).unitFareMinor,
            isActiveLock: true
          })),
          { transaction }
        );

        const [affectedCount] = await TripSeat.update(
          {
            status: SEAT_STATUS.RESERVED,
            reservedByBookingId: booking.id,
            reservedUntil: expiresAt
          },
          {
            where: {
              id: { [Op.in]: uniqueSeatIds },
              tripId: trip.id,
              status: SEAT_STATUS.AVAILABLE
            },
            transaction
          }
        );

        if (affectedCount !== uniqueSeatIds.length) {
          throw new ApiError(HTTP_STATUS.CONFLICT, 'Concurrent modification detected while locking seats', {
            code: 'SEAT_UNAVAILABLE'
          });
        }

        const remainingAvailable = await TripSeat.count({
          where: { tripId: trip.id, status: SEAT_STATUS.AVAILABLE },
          transaction
        });
        await trip.update({ availableSeats: remainingAvailable }, { transaction });

        await this.auditLogs.record(
          {
            actorUserId: user.id,
            actorRole: user.role,
            action: 'BOOKING_CREATED',
            entityType: 'Booking',
            entityId: booking.id,
            afterState: {
              bookingReference: booking.bookingReference,
              tripId: trip.id,
              seats: lockedSeats.map((s) => s.seatNumber),
              totalAmountMinor: Number(booking.totalAmountMinor),
              currency: booking.currency,
              expiresAt
            },
            ipAddress: actorContext.ipAddress,
            userAgent: actorContext.userAgent,
            correlationId: actorContext.correlationId
          },
          { transaction }
        );

        await this.outbox.enqueue(
          {
            aggregateType: 'Booking',
            aggregateId: booking.id,
            eventType: EVENT_TYPES.BOOKING_CREATED,
            payload: {
              bookingId: booking.id,
              bookingReference: booking.bookingReference,
              userId: user.id,
              tripId: trip.id,
              seatNumbers: lockedSeats.map((s) => s.seatNumber),
              totalAmountMinor: Number(booking.totalAmountMinor),
              currency: booking.currency,
              expiresAt: expiresAt.toISOString()
            },
            correlationId: actorContext.correlationId
          },
          { transaction }
        );

        return booking.id;
      });

      const booking = await this.bookings.findByIdWithDetails(bookingId);
      const result = { booking, idempotentReplay: false };

      if (idempotencyKey) {
        await this.idempotency.saveResponse({
          idempotencyKey,
          scope: BOOKING_IDEMPOTENCY_SCOPE,
          userId: user.id,
          requestHash,
          responseStatus: HTTP_STATUS.CREATED,
          responseBody: { booking }
        });
      }

      return result;
    } catch (err) {
      if (
        err instanceof UniqueConstraintError ||
        err?.parent?.code === '23505' ||
        err?.parent?.code === '40001'
      ) {
        if (err?.parent?.constraint === 'bookings_idempotency_key_key' && idempotencyKey) {
          const existing = await this.bookings.findByIdempotencyKey(idempotencyKey);
          if (existing) {
            return { booking: await this.bookings.findByIdWithDetails(existing.id), idempotentReplay: true };
          }
        }
        throw new ApiError(HTTP_STATUS.CONFLICT, 'One or more selected seats were just reserved by another passenger', {
          code: 'SEAT_UNAVAILABLE'
        });
      }
      throw err;
    }
  }

  async getMyBookings(userId, query) {
    return this.bookings.listByUser(userId, query);
  }

  async getBookingById(user, bookingId) {
    const booking = await this.bookings.findByIdWithDetails(bookingId);
    if (!booking) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Booking not found', { code: 'BOOKING_NOT_FOUND' });
    }

    if (user.role === USER_ROLES.PASSENGER && booking.userId !== user.id) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Access denied to this booking', {
        code: 'BOOKING_ACCESS_FORBIDDEN'
      });
    }

    return booking;
  }

  async cancelBooking(user, bookingId, reason = 'Passenger requested cancellation', actorContext = {}) {
    await sequelize.transaction(async (transaction) => {
      const booking = await Booking.findByPk(bookingId, {
        lock: transaction.LOCK.UPDATE,
        transaction
      });

      if (!booking) {
        throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Booking not found', { code: 'BOOKING_NOT_FOUND' });
      }

      if (user.role !== USER_ROLES.ADMIN && booking.userId !== user.id) {
        throw new ApiError(HTTP_STATUS.FORBIDDEN, 'You can only cancel your own bookings', {
          code: 'BOOKING_ACCESS_FORBIDDEN'
        });
      }

      const trip = await Trip.findByPk(booking.tripId, {
        lock: transaction.LOCK.UPDATE,
        transaction
      });

      if (await Ticket.count({ where: { bookingId: booking.id, status: TICKET_STATUS.USED }, transaction })) {
        throw new ApiError(409, 'This booking has already been used for boarding', { code: 'ALREADY_BOARDED' });
      }
      if (user.role !== USER_ROLES.ADMIN && trip && new Date(trip.departureTime).getTime() <= Date.now()) {
        throw new ApiError(HTTP_STATUS.CONFLICT, 'Cannot cancel booking after trip departure', {
          code: 'TRIP_ALREADY_DEPARTED'
        });
      }

      const succeededPayment = await Payment.findOne({
        where: { bookingId: booking.id, status: PAYMENT_STATUS.SUCCEEDED },
        transaction
      });

      const targetStatus =
        booking.status === BOOKING_STATUS.CONFIRMED && succeededPayment
          ? BOOKING_STATUS.REFUND_PENDING
          : BOOKING_STATUS.CANCELLED;

      assertValidBookingTransition(booking.status, targetStatus);

      await booking.update(
        { status: targetStatus, cancelledAt: new Date() },
        { transaction }
      );

      await BookingSeat.update(
        { isActiveLock: false },
        { where: { bookingId: booking.id }, transaction }
      );

      await TripSeat.update(
        { status: SEAT_STATUS.AVAILABLE, reservedByBookingId: null, reservedUntil: null },
        {
          where: {
            tripId: booking.tripId,
            reservedByBookingId: booking.id
          },
          transaction
        }
      );

      if (trip) {
        const remaining = await TripSeat.count({
          where: { tripId: trip.id, status: SEAT_STATUS.AVAILABLE },
          transaction
        });
        await trip.update({ availableSeats: remaining }, { transaction });
      }

      await Ticket.update(
        { status: TICKET_STATUS.REVOKED, revokedAt: new Date() },
        {
          where: {
            bookingId: booking.id,
            status: { [Op.ne]: TICKET_STATUS.REVOKED }
          },
          transaction
        }
      );

      if (targetStatus === BOOKING_STATUS.REFUND_PENDING && succeededPayment) {
        await Refund.create(
          {
            refundReference: generateId('rfd'),
            bookingId: booking.id,
            paymentId: succeededPayment.id,
            requestedBy: booking.userId,
            amountMinor: booking.totalAmountMinor,
            currency: booking.currency,
            reason,
            status: REFUND_STATUS.REQUESTED
          },
          { transaction }
        );
      }

      await Notification.create(
        {
          userId: booking.userId,
          channel: 'IN_APP',
          eventType: targetStatus === BOOKING_STATUS.REFUND_PENDING ? 'REFUND_REQUESTED' : 'BOOKING_CANCELLED',
          title:
            targetStatus === BOOKING_STATUS.REFUND_PENDING
              ? 'Cancellation & Refund Requested'
              : 'Booking Cancelled',
          message:
            targetStatus === BOOKING_STATUS.REFUND_PENDING
              ? `Booking ${booking.bookingReference} has been cancelled and queued for refund review.`
              : `Booking ${booking.bookingReference} has been cancelled and reserved seats were released.`,
          metadata: { bookingId: booking.id, bookingReference: booking.bookingReference }
        },
        { transaction }
      );

      await this.auditLogs.record(
        {
          actorUserId: user.id,
          actorRole: user.role,
          action: 'BOOKING_CANCELLED',
          entityType: 'Booking',
          entityId: booking.id,
          afterState: { status: targetStatus, reason },
          ipAddress: actorContext.ipAddress,
          userAgent: actorContext.userAgent,
          correlationId: actorContext.correlationId
        },
        { transaction }
      );

      await this.outbox.enqueue(
        {
          aggregateType: 'Booking',
          aggregateId: booking.id,
          eventType: targetStatus === BOOKING_STATUS.REFUND_PENDING ? 'REFUND_REQUESTED' : 'BOOKING_CANCELLED',
          payload: {
            bookingId: booking.id,
            bookingReference: booking.bookingReference,
            userId: booking.userId,
            status: targetStatus,
            reason
          },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );
    });

    return this.bookings.findByIdWithDetails(bookingId);
  }

  /**
   * Periodic background sweep releasing expired PENDING_PAYMENT reservations safely with SKIP LOCKED.
   */
  async expireStaleReservations(batchSize = 50) {
    return sequelize.transaction(async (transaction) => {
      const expired = await this.bookings.findExpiredPendingBatch(batchSize, { transaction });
      const touchedTripIds = new Set();
      let expiredCount = 0;

      for (const booking of expired) {
        await booking.update({ status: BOOKING_STATUS.EXPIRED }, { transaction });
        await BookingSeat.update(
          { isActiveLock: false },
          { where: { bookingId: booking.id }, transaction }
        );
        await TripSeat.update(
          { status: SEAT_STATUS.AVAILABLE, reservedByBookingId: null, reservedUntil: null },
          {
            where: {
              tripId: booking.tripId,
              reservedByBookingId: booking.id,
              status: SEAT_STATUS.RESERVED
            },
            transaction
          }
        );

        touchedTripIds.add(booking.tripId);
        expiredCount += 1;

        await this.outbox.enqueue(
          {
            aggregateType: 'Booking',
            aggregateId: booking.id,
            eventType: EVENT_TYPES.BOOKING_EXPIRED,
            payload: {
              bookingId: booking.id,
              bookingReference: booking.bookingReference,
              tripId: booking.tripId,
              userId: booking.userId
            }
          },
          { transaction }
        );
      }

      for (const tripId of touchedTripIds) {
        const availableSeats = await TripSeat.count({
          where: { tripId, status: SEAT_STATUS.AVAILABLE },
          transaction
        });
        await Trip.update({ availableSeats }, { where: { id: tripId }, transaction });
      }

      return { expiredCount, updatedTrips: touchedTripIds.size };
    });
  }
}

export const bookingService = new BookingService();
