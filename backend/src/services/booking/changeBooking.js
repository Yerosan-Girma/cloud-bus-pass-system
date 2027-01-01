import crypto from 'node:crypto';
import { sequelize, Booking, BookingSeat, Trip, TripSeat, Ticket, Notification } from '../../models/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { pricingService } from '../pricing/pricing.service.js';
import { outboxRepository } from '../../repositories/outbox.repository.js';
import { auditLogRepository } from '../../repositories/auditLog.repository.js';

// An exchange never initiates a charge or a refund. Keep the original fare snapshot for accounting.
export async function exchangeBooking(user, bookingId, { tripId, moves }) {
  return sequelize.transaction(async transaction => {
    const locked = { transaction, lock: transaction.LOCK.UPDATE };
    const booking = await Booking.findByPk(bookingId, locked);
    if (!booking || booking.userId !== user.id) throw new ApiError(404, 'Booking not found');
    if (booking.status !== 'CONFIRMED') throw new ApiError(409, 'Only confirmed reservations can be changed');
    const trips = await Trip.findAll({
      ...locked, where: { id: [...new Set([booking.tripId, tripId])] }, order: [['id', 'ASC']]
    });
    const from = trips.find(t => t.id === booking.tripId);
    const to = trips.find(t => t.id === tripId);
    if (!to || !from || from.operatorId !== to.operatorId || from.routeId !== to.routeId ||
        trips.some(t => t.status !== 'SCHEDULED' || t.departureTime.getTime() <= Date.now())) {
      throw new ApiError(409, 'Choose a future departure on the same route and operator');
    }
    const links = await BookingSeat.findAll({ ...locked, where: { bookingId, isActiveLock: true } });
    const tickets = await Ticket.findAll({ ...locked, where: { bookingId } });
    if (links.length !== moves.length || tickets.length !== links.length ||
        tickets.some(t => !['ACTIVE','PENDING_GENERATION'].includes(t.status))) {
      throw new ApiError(409, 'All tickets must be unused and included in the change');
    }
    const seats = await TripSeat.findAll({
      ...locked, where: { id: moves.flatMap(m => [m.from, m.to]) }, order: [['id', 'ASC']]
    });
    const byId = new Map(seats.map(s => [s.id, s]));
    const changes = moves.map(move => {
      const link = links.find(l => l.tripSeatId === move.from);
      const old = byId.get(move.from);
      const next = byId.get(move.to);
      const ticket = tickets.find(t => t.seatNumber === link?.seatNumber);
      if (!link || !old || old.reservedByBookingId !== bookingId || old.status !== 'BOOKED' ||
          !next || next.tripId !== tripId || next.status !== 'AVAILABLE' || !ticket) {
        throw new ApiError(409, 'Seat selection changed. Refresh and try again.');
      }
      return { link, old, next, ticket };
    });
    const price = await pricingService.calculateTripFare({
      routeId: to.routeId, tripSeats: changes.map(c => c.next), transaction
    });
    if (price.currency !== booking.currency || Number(price.totalAmountMinor) !== Number(booking.totalAmountMinor) ||
        changes.some(c => Number(c.link.unitFareMinor) !== Number(price.seatBreakdown.find(s => s.tripSeatId === c.next.id)?.unitFareMinor))) {
      throw new ApiError(409, 'Only equal-fare exchanges are supported. Your original seats are unchanged.');
    }
    for (const { link, old, next, ticket } of changes) {
      await next.update({ status: 'BOOKED', reservedByBookingId: bookingId, reservedUntil: null }, { transaction });
      await old.update({ status: 'AVAILABLE', reservedByBookingId: null, reservedUntil: null }, { transaction });
      await link.update({ tripId, tripSeatId: next.id, seatNumber: next.seatNumber }, { transaction });
      const tokenId = crypto.randomBytes(24).toString('base64url');
      await ticket.update({
        tripId, seatNumber: next.seatNumber, tokenId, pdfS3Key: null, status: 'PENDING_GENERATION',
        qrTokenHash: crypto.createHash('sha256').update(tokenId).digest('hex'),
        reissueCount: ticket.reissueCount + 1, expiresAt: new Date(to.arrivalTime.getTime() + 86400000)
      }, { transaction });
      await outboxRepository.enqueue({
        aggregateType: 'Ticket', aggregateId: ticket.id, eventType: 'TICKET_REISSUED',
        payload: { ticketId: ticket.id, bookingId, userId: user.id, reissueCount: ticket.reissueCount }
      }, { transaction });
    }
    await booking.update({ tripId }, { transaction });
    for (const trip of trips) {
      const availableSeats = await TripSeat.count({ where: { tripId: trip.id, status: 'AVAILABLE' }, transaction });
      await trip.update({ availableSeats }, { transaction });
    }
    await auditLogRepository.record({
      actorUserId: user.id, actorRole: user.role, entityType: 'Booking', entityId: bookingId,
      action: 'BOOKING_CHANGED', beforeState: { tripId: from.id }, afterState: { tripId, moves }
    }, { transaction });
    await Notification.create({
      userId: user.id, eventType: 'BOOKING_CHANGED', title: 'Your reservation changed',
      message: 'Download the new tickets for ' + booking.bookingReference + '. Previous QR codes are invalid.'
    }, { transaction });
    return { bookingId, tripId };
  });
}
