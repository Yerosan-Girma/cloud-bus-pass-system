import crypto from 'node:crypto';
import { Op } from 'sequelize';
import {
  sequelize,
  Booking,
  BookingSeat,
  Trip,
  TripSeat,
  Ticket,
  Payment,
  Refund,
  BusPass,
  BusPassPlan,
  Notification
} from '../../models/index.js';
import { paymentRepository } from '../../repositories/payment.repository.js';
import { refundRepository } from '../../repositories/refund.repository.js';
import { auditLogRepository } from '../../repositories/auditLog.repository.js';
import { outboxRepository } from '../../repositories/outbox.repository.js';
import { assertValidBookingTransition } from '../booking/bookingStateMachine.js';
import { MockPaymentProvider, signMockWebhookPayload } from '../../integrations/payment/mockPayment.provider.js';
import { ChapaPaymentProvider } from '../../integrations/payment/chapaPayment.provider.js';
import { ApiError } from '../../utils/ApiError.js';
import { generateId } from '../../utils/generateId.js';
import { env } from '../../config/environment.js';
import {
  HTTP_STATUS,
  USER_ROLES,
  BOOKING_STATUS,
  SEAT_STATUS,
  TICKET_STATUS,
  PAYMENT_STATUS,
  REFUND_STATUS,
  PASS_STATUS,
  EVENT_TYPES
} from '../../constants/index.js';

export function resolvePaymentProvider(providerName = env.paymentProvider) {
  return String(providerName).toLowerCase() === 'chapa'
    ? new ChapaPaymentProvider()
    : new MockPaymentProvider();
}

export class PaymentService {
  constructor({
    payments = paymentRepository,
    refunds = refundRepository,
    auditLogs = auditLogRepository,
    outbox = outboxRepository,
    provider = resolvePaymentProvider()
  } = {}) {
    this.payments = payments;
    this.refunds = refunds;
    this.auditLogs = auditLogs;
    this.outbox = outbox;
    this.provider = provider;
  }

  async initiatePayment(user, payload, actorContext = {}, { renewal = false } = {}) {
    const isRenewal = Boolean(renewal || payload.renewal);
    const existingByIdempotency = await this.payments.findByIdempotencyKey(payload.idempotencyKey);
    if (existingByIdempotency) {
      if (existingByIdempotency.userId !== user.id ||
          (existingByIdempotency.bookingId ?? null) !== (payload.bookingId ?? null) ||
          (existingByIdempotency.busPassId ?? null) !== (payload.busPassId ?? null) ||
          Boolean(existingByIdempotency.metadata?.renewal) !== isRenewal) {
        throw new ApiError(HTTP_STATUS.CONFLICT, 'Payment key was used for a different request', {
          code: 'IDEMPOTENCY_CONFLICT'
        });
      }
      return { payment: existingByIdempotency, idempotentReplay: true };
    }

    const payment = await sequelize.transaction(async (transaction) => {
      let amountMinor;
      let currency;
      let email = user.email;
      let fullName = user.fullName;

      if (payload.bookingId) {
        const booking = await Booking.findByPk(payload.bookingId, {
          lock: transaction.LOCK.UPDATE,
          transaction
        });

        if (!booking) {
          throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Booking not found', { code: 'BOOKING_NOT_FOUND' });
        }
        if (booking.userId !== user.id && user.role !== USER_ROLES.ADMIN) {
          throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Access denied to pay for this booking', {
            code: 'BOOKING_ACCESS_FORBIDDEN'
          });
        }
        if (booking.status === BOOKING_STATUS.CONFIRMED) {
          throw new ApiError(HTTP_STATUS.CONFLICT, 'Booking is already paid and confirmed', {
            code: 'BOOKING_ALREADY_PAID'
          });
        }
        if (booking.status !== BOOKING_STATUS.PENDING_PAYMENT) {
          throw new ApiError(
            HTTP_STATUS.CONFLICT,
            `Cannot initiate payment for booking in status ${booking.status}`,
            { code: 'INVALID_BOOKING_STATE' }
          );
        }
        if (new Date(booking.expiresAt).getTime() <= Date.now()) {
          await booking.update({ status: BOOKING_STATUS.EXPIRED }, { transaction });
          await BookingSeat.update(
            { isActiveLock: false },
            { where: { bookingId: booking.id }, transaction }
          );
          await TripSeat.update(
            { status: SEAT_STATUS.AVAILABLE, reservedByBookingId: null, reservedUntil: null },
            { where: { tripId: booking.tripId, reservedByBookingId: booking.id }, transaction }
          );
          const availableSeats = await TripSeat.count({
            where: { tripId: booking.tripId, status: SEAT_STATUS.AVAILABLE },
            transaction
          });
          await Trip.update({ availableSeats }, { where: { id: booking.tripId }, transaction });

          return null; // commit the seat release before reporting the conflict
        }

        const alreadySucceeded = await Payment.findOne({
          where: { bookingId: booking.id, status: PAYMENT_STATUS.SUCCEEDED },
          transaction
        });
        if (alreadySucceeded) {
          throw new ApiError(HTTP_STATUS.CONFLICT, 'Booking already has a completed payment', {
            code: 'ALREADY_PAID'
          });
        }

        // Strict server-side pricing values from DB
        amountMinor = Number(booking.totalAmountMinor);
        currency = booking.currency;
        email = booking.passengerEmail;
        fullName = booking.passengerName;
      } else {
        const busPass = await BusPass.findByPk(payload.busPassId, {
          lock: transaction.LOCK.UPDATE,
          transaction
        });
        if (!busPass) {
          throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Bus pass not found', { code: 'PASS_NOT_FOUND' });
        }
        if (busPass.userId !== user.id && user.role !== USER_ROLES.ADMIN) {
          throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Access denied to this bus pass', {
            code: 'PASS_ACCESS_FORBIDDEN'
          });
        }
        if (busPass.status === PASS_STATUS.REVOKED || (!isRenewal && busPass.status !== PASS_STATUS.INACTIVE)) {
          throw new ApiError(409, 'Pass cannot be paid in this state', { code: 'INVALID_PASS_STATE' });
        }
        if (!isRenewal) {
          const alreadyPaid = await Payment.findOne({
            where: { busPassId: busPass.id, status: PAYMENT_STATUS.SUCCEEDED },
            transaction
          });
          if (alreadyPaid) {
            throw new ApiError(HTTP_STATUS.CONFLICT, 'Bus pass already has a completed payment', {
              code: 'ALREADY_PAID'
            });
          }
        }
        const plan = await BusPassPlan.findByPk(busPass.planId, { transaction });
        if (!plan || !plan.isActive) {
          throw new ApiError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'Bus pass plan is unavailable', {
            code: 'PLAN_UNAVAILABLE'
          });
        }
        amountMinor = Number(plan.priceMinor);
        currency = plan.currency;
      }

      const paymentReference = generateId('pay');
      const initResult = await this.provider.initializePayment({
        paymentReference,
        amountMinor,
        currency,
        email,
        fullName,
        simulateOutcome: payload.simulateOutcome
      });

      const created = await Payment.create(
        {
          paymentReference,
          bookingId: payload.bookingId || null,
          busPassId: payload.busPassId || null,
          userId: user.id,
          provider: initResult.provider,
          providerTransactionRef: initResult.providerTransactionRef,
          amountMinor,
          currency,
          status: initResult.status || PAYMENT_STATUS.INITIATED,
          idempotencyKey: payload.idempotencyKey,
          metadata: {
            renewal: isRenewal,
            checkoutUrl: initResult.checkoutUrl,
            simulatedOutcome: payload.simulateOutcome || 'PENDING',
            processedWebhookEvents: []
          }
        },
        { transaction }
      );

      await this.auditLogs.record(
        {
          actorUserId: user.id,
          actorRole: user.role,
          action: 'PAYMENT_INITIATED',
          entityType: 'Payment',
          entityId: created.id,
          afterState: {
            paymentReference,
            bookingId: created.bookingId,
            busPassId: created.busPassId,
            amountMinor,
            currency,
            provider: created.provider
          },
          ipAddress: actorContext.ipAddress,
          userAgent: actorContext.userAgent,
          correlationId: actorContext.correlationId
        },
        { transaction }
      );

      return created;
    });

    if (!payment) {
      throw new ApiError(409, 'Booking reservation hold has expired', { code: 'RESERVATION_EXPIRED' });
    }

    // If caller explicitly requests immediate simulated outcome in mock mode during dev/tests
    if (
      env.paymentProvider === 'mock' &&
      !env.isProduction &&
      ['SUCCEEDED', 'FAILED'].includes(String(payload.simulateOutcome).toUpperCase())
    ) {
      return this.simulateMockWebhook(user, payment.id, {
        outcome: String(payload.simulateOutcome).toUpperCase(),
        eventId: generateId('evt')
      }, actorContext);
    }

    return { payment, idempotentReplay: false };
  }

  /**
   * Non-production helper allowing authenticated frontend/owners to trigger a genuine HMAC-signed
   * webhook event without exposing webhook signing secrets in browser code.
   */
  async simulateMockWebhook(user, paymentId, { outcome, eventId }, actorContext = {}) {
    if (env.isProduction || env.paymentProvider !== 'mock') {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Mock webhook simulation is disabled in production', {
        code: 'SIMULATION_DISABLED'
      });
    }

    const payment = await this.payments.findByPk(paymentId);
    if (!payment) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Payment not found', { code: 'PAYMENT_NOT_FOUND' });
    }
    if (payment.userId !== user.id && user.role !== USER_ROLES.ADMIN) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Access denied to simulate payment', {
        code: 'PAYMENT_ACCESS_FORBIDDEN'
      });
    }

    const webhookPayload = {
      eventId: eventId || generateId('whevt'),
      paymentReference: payment.paymentReference,
      providerTransactionRef: payment.providerTransactionRef,
      status: outcome,
      amountMinor: Number(payment.amountMinor),
      currency: payment.currency
    };
    const rawBody = JSON.stringify(webhookPayload);
    const signature = signMockWebhookPayload(rawBody);

    return this.processWebhook({
      rawBody,
      payload: webhookPayload,
      signature,
      correlationId: actorContext.correlationId
    });
  }

  /**
   * Processes verified provider webhooks idempotently inside a PostgreSQL transaction.
   * Handles duplicate webhooks, amount/currency tampering, and late payments after reservation expiry.
   */
  async processWebhook({ rawBody, payload, signature, correlationId = null }) {
    if (!this.provider.verifyWebhookSignature({ rawBody, payload, signature })) {
      await this.auditLogs.record({
        action: 'WEBHOOK_SIGNATURE_INVALID',
        entityType: 'Payment',
        entityId: payload?.paymentReference || 'unknown',
        afterState: { reason: 'Invalid HMAC signature' },
        correlationId
      });
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, 'Invalid webhook signature', {
        code: 'INVALID_WEBHOOK_SIGNATURE'
      });
    }

    if (this.provider instanceof ChapaPaymentProvider) {
      const ref = payload.tx_ref;
      if (typeof ref !== 'string' || !ref || !(await this.payments.findByReference(ref))) {
        throw new ApiError(404, 'Unknown payment reference');
      }
      const verified = await this.provider.verifyPayment({ providerTransactionRef: ref });
      payload = { ...verified, paymentReference: ref };
    }

    const incomingStatus = String(payload?.status || '').toUpperCase();
    const webhookEventId = payload?.eventId || null;

    if (!['SUCCEEDED', 'FAILED', 'PENDING'].includes(incomingStatus)) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, `Unsupported payment webhook status: ${incomingStatus}`, {
        code: 'INVALID_WEBHOOK_STATUS'
      });
    }

    return sequelize.transaction(async (transaction) => {
      let payment = null;
      if (payload.paymentReference) {
        payment = await this.payments.findByReference(payload.paymentReference, { transaction, lock: true });
      }
      if (!payment && payload.providerTransactionRef) {
        payment = await this.payments.findByProviderRef(payload.providerTransactionRef, { transaction, lock: true });
      }
      if (!payment) {
        throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Referenced payment not found', { code: 'PAYMENT_NOT_FOUND' });
      }

      if (payment.provider !== env.paymentProvider) throw new ApiError(409, 'Payment provider mismatch');
      const processedEvents = Array.isArray(payment.metadata?.processedWebhookEvents)
        ? payment.metadata.processedWebhookEvents
        : [];

      // Idempotent guard for duplicate webhook event IDs or already-succeeded payments
      if (
        (webhookEventId && processedEvents.includes(webhookEventId)) ||
        [PAYMENT_STATUS.SUCCEEDED, PAYMENT_STATUS.REFUNDED].includes(payment.status) ||
        (payment.status === PAYMENT_STATUS.FAILED && incomingStatus === PAYMENT_STATUS.PENDING)
      ) {
        await this.auditLogs.record(
          {
            actorUserId: payment.userId,
            action: 'PAYMENT_WEBHOOK_DUPLICATE_IGNORED',
            entityType: 'Payment',
            entityId: payment.id,
            afterState: { webhookEventId, incomingStatus, currentStatus: payment.status },
            correlationId
          },
          { transaction }
        );
        return {
          payment,
          idempotent: true,
          duplicateIgnored: true,
          reconciledAction: 'DUPLICATE_IGNORED'
        };
      }

      // Amount and currency verification against PostgreSQL payment record
      if (
        Number(payload.amountMinor) !== Number(payment.amountMinor) ||
        String(payload.currency || '').toUpperCase() !== String(payment.currency).toUpperCase()
      ) {
        await this.auditLogs.record(
          {
            actorUserId: payment.userId,
            action: 'PAYMENT_AMOUNT_TAMPER_DETECTED',
            entityType: 'Payment',
            entityId: payment.id,
            afterState: {
              expectedAmountMinor: Number(payment.amountMinor),
              receivedAmountMinor: Number(payload.amountMinor),
              expectedCurrency: payment.currency,
              receivedCurrency: payload.currency
            },
            correlationId
          },
          { transaction }
        );
        throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Webhook payment amount or currency mismatch', {
          code: 'PAYMENT_AMOUNT_MISMATCH'
        });
      }

      const nextEvents = webhookEventId ? [...processedEvents, webhookEventId] : processedEvents;

      if (incomingStatus !== PAYMENT_STATUS.SUCCEEDED) {
        await payment.update(
          {
            status: incomingStatus,
            metadata: { ...payment.metadata, processedWebhookEvents: nextEvents }
          },
          { transaction }
        );

        await this.auditLogs.record(
          {
            actorUserId: payment.userId,
            action: `PAYMENT_${incomingStatus}`,
            entityType: 'Payment',
            entityId: payment.id,
            afterState: { status: incomingStatus, webhookEventId },
            correlationId
          },
          { transaction }
        );

        if (incomingStatus === PAYMENT_STATUS.FAILED) {
          await Notification.create(
            {
              userId: payment.userId,
              channel: 'IN_APP',
              eventType: 'PAYMENT_FAILED',
              title: 'Payment Failed',
              message: payment.busPassId
                ? `Payment ${payment.paymentReference} did not succeed. Please retry your bus pass payment.`
                : `Payment ${payment.paymentReference} did not succeed. Please retry before your hold expires.`,
              metadata: { paymentId: payment.id, bookingId: payment.bookingId, busPassId: payment.busPassId }
            },
            { transaction }
          );
        }

        return { payment, idempotent: false, duplicateIgnored: false };
      }

      // Payment succeeded
      const now = new Date();
      let reconciledAction = 'CONFIRMED';

      if (payment.bookingId) {
        const booking = await Booking.findByPk(payment.bookingId, {
          lock: transaction.LOCK.UPDATE,
          transaction
        });
        if (!booking) {
          throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Booking linked to payment not found', {
            code: 'BOOKING_NOT_FOUND'
          });
        }

        const trip = await Trip.findByPk(booking.tripId, {
          lock: transaction.LOCK.UPDATE,
          transaction
        });

        const bookingSeats = await BookingSeat.findAll({
          where: { bookingId: booking.id },
          order: [['seatNumber', 'ASC']],
          transaction
        });

        const tripSeats = await TripSeat.findAll({
          where: { id: { [Op.in]: bookingSeats.map((bs) => bs.tripSeatId) } },
          lock: transaction.LOCK.UPDATE,
          transaction
        });

        const allSeatsStillHeldByBooking =
          tripSeats.length === bookingSeats.length &&
          tripSeats.every(
            (ts) => ts.status === SEAT_STATUS.RESERVED && ts.reservedByBookingId === booking.id
          );

        const isHoldStillValid =
          booking.status === BOOKING_STATUS.PENDING_PAYMENT &&
          new Date(booking.expiresAt).getTime() > now.getTime() &&
          allSeatsStillHeldByBooking;

        if (!isHoldStillValid) {
          // Late payment after reservation expiration / cancellation: NEVER double-book.
          reconciledAction = 'LATE_PAYMENT_ROUTED_TO_REFUND';
          assertValidBookingTransition(booking.status, BOOKING_STATUS.REFUND_PENDING);

          await payment.update(
            {
              status: PAYMENT_STATUS.SUCCEEDED,
              paidAt: now,
              metadata: {
                ...payment.metadata,
                processedWebhookEvents: nextEvents,
                latePaymentReconciliation: true
              }
            },
            { transaction }
          );

          await booking.update({ status: BOOKING_STATUS.REFUND_PENDING }, { transaction });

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

          if (trip) {
            const availableSeats = await TripSeat.count({
              where: { tripId: trip.id, status: SEAT_STATUS.AVAILABLE },
              transaction
            });
            await trip.update({ availableSeats }, { transaction });
          }

          const refund = await Refund.create(
            {
              refundReference: generateId('rfd'),
              bookingId: booking.id,
              paymentId: payment.id,
              requestedBy: payment.userId,
              amountMinor: payment.amountMinor,
              currency: payment.currency,
              reason: 'Late payment succeeded after reservation expired; routed to refund reconciliation',
              status: REFUND_STATUS.REQUESTED
            },
            { transaction }
          );

          await Notification.create(
            {
              userId: booking.userId,
              channel: 'IN_APP',
              eventType: 'LATE_PAYMENT_RECONCILIATION',
              title: 'Payment Received After Seat Hold Expired',
              message: `Your payment ${payment.paymentReference} arrived after seat hold expiry for booking ${booking.bookingReference}. Refund ${refund.refundReference} has been opened automatically.`,
              metadata: { bookingId: booking.id, paymentId: payment.id, refundId: refund.id }
            },
            { transaction }
          );

          await this.auditLogs.record(
            {
              actorUserId: payment.userId,
              action: 'LATE_PAYMENT_RECONCILED',
              entityType: 'Booking',
              entityId: booking.id,
              afterState: {
                paymentId: payment.id,
                refundId: refund.id,
                previousBookingStatus: booking.status
              },
              correlationId
            },
            { transaction }
          );

          await this.outbox.enqueue(
            {
              aggregateType: 'Refund',
              aggregateId: refund.id,
              eventType: 'LATE_PAYMENT_RECONCILIATION',
              payload: {
                refundId: refund.id,
                bookingId: booking.id,
                paymentId: payment.id,
                userId: booking.userId,
                amountMinor: Number(payment.amountMinor),
                currency: payment.currency
              },
              correlationId
            },
            { transaction }
          );

          return { payment, booking, refund, idempotent: false, duplicateIgnored: false, reconciledAction };
        }

        // Normal on-time confirmation flow
        assertValidBookingTransition(booking.status, BOOKING_STATUS.CONFIRMED);

        await payment.update(
          {
            status: PAYMENT_STATUS.SUCCEEDED,
            paidAt: now,
            metadata: { ...payment.metadata, processedWebhookEvents: nextEvents }
          },
          { transaction }
        );

        await booking.update(
          { status: BOOKING_STATUS.CONFIRMED, confirmedAt: now },
          { transaction }
        );

        await TripSeat.update(
          { status: SEAT_STATUS.BOOKED, reservedUntil: null },
          {
            where: {
              tripId: booking.tripId,
              reservedByBookingId: booking.id
            },
            transaction
          }
        );

        if (trip) {
          const availableSeats = await TripSeat.count({
            where: { tripId: trip.id, status: SEAT_STATUS.AVAILABLE },
            transaction
          });
          await trip.update({ availableSeats }, { transaction });
        }

        const ticketExpiresAt = trip
          ? new Date(new Date(trip.arrivalTime).getTime() + 24 * 3600 * 1000)
          : new Date(now.getTime() + 7 * 24 * 3600 * 1000);

        const createdTickets = [];
        for (const seat of bookingSeats) {
          const tokenId = crypto.randomBytes(24).toString('base64url');
          const qrTokenHash = crypto.createHash('sha256').update(tokenId).digest('hex');

          const ticket = await Ticket.create(
            {
              ticketReference: generateId('tkt'),
              bookingId: booking.id,
              tripId: booking.tripId,
              userId: booking.userId,
              seatNumber: seat.seatNumber,
              passengerName: seat.travelerName || booking.passengerName,
              tokenId,
              qrTokenHash,
              status: TICKET_STATUS.PENDING_GENERATION,
              issuedAt: now,
              expiresAt: ticketExpiresAt
            },
            { transaction }
          );
          createdTickets.push(ticket);
        }

        await Notification.create(
          {
            userId: booking.userId,
            channel: 'IN_APP',
            eventType: EVENT_TYPES.BOOKING_CONFIRMED,
            title: 'Booking Confirmed & Tickets Queued',
            message: `Booking ${booking.bookingReference} is confirmed for ${createdTickets.length} seat(s). Your digital QR ticket PDF is being prepared.`,
            metadata: {
              bookingId: booking.id,
              bookingReference: booking.bookingReference,
              ticketIds: createdTickets.map((t) => t.id)
            }
          },
          { transaction }
        );

        await this.auditLogs.record(
          {
            actorUserId: payment.userId,
            action: 'BOOKING_CONFIRMED',
            entityType: 'Booking',
            entityId: booking.id,
            afterState: {
              paymentId: payment.id,
              ticketIds: createdTickets.map((t) => t.id),
              amountMinor: Number(payment.amountMinor)
            },
            correlationId
          },
          { transaction }
        );

        await this.outbox.enqueue(
          {
            aggregateType: 'Booking',
            aggregateId: booking.id,
            eventType: EVENT_TYPES.BOOKING_CONFIRMED,
            payload: {
              bookingId: booking.id,
              bookingReference: booking.bookingReference,
              paymentId: payment.id,
              paymentReference: payment.paymentReference,
              userId: booking.userId,
              ticketIds: createdTickets.map((t) => t.id),
              amountMinor: Number(payment.amountMinor),
              currency: payment.currency
            },
            correlationId
          },
          { transaction }
        );

        return {
          payment,
          booking,
          tickets: createdTickets,
          idempotent: false,
          duplicateIgnored: false,
          reconciledAction
        };
      }

      // Bus pass purchase/renewal payment confirmation
      if (payment.busPassId) {
        const busPass = await BusPass.findByPk(payment.busPassId, {
          lock: transaction.LOCK.UPDATE,
          transaction
        });
        if (!busPass) {
          throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Bus pass linked to payment not found', {
            code: 'PASS_NOT_FOUND'
          });
        }
        const plan = await BusPassPlan.findByPk(busPass.planId, { transaction });
        await payment.update(
          {
            status: PAYMENT_STATUS.SUCCEEDED,
            paidAt: now,
            metadata: { ...payment.metadata, processedWebhookEvents: nextEvents }
          },
          { transaction }
        );

        const isRenewal = Boolean(payment.metadata?.renewal);
        if (isRenewal && busPass.expiresAt && new Date(busPass.expiresAt).getTime() > now.getTime()) {
          const extendedExpiry = new Date(new Date(busPass.expiresAt).getTime() + plan.validityDays * 86400_000);
          await busPass.update(
            {
              status: PASS_STATUS.ACTIVE,
              expiresAt: extendedExpiry,
              remainingRides:
                plan.maxRides != null
                  ? Number(busPass.remainingRides || 0) + Number(plan.maxRides)
                  : null
            },
            { transaction }
          );
        } else if (plan.activationMode === 'ON_FIRST_USE' && !isRenewal) {
          await busPass.update(
            {
              status: PASS_STATUS.INACTIVE,
              remainingRides: plan.maxRides ?? null
            },
            { transaction }
          );
        } else {
          await busPass.update(
            {
              status: PASS_STATUS.ACTIVE,
              activatedAt: busPass.activatedAt || now,
              expiresAt: new Date(now.getTime() + plan.validityDays * 86400_000),
              remainingRides: plan.maxRides ?? null
            },
            { transaction }
          );
        }

        await Notification.create(
          {
            userId: busPass.userId,
            channel: 'IN_APP',
            eventType: isRenewal ? EVENT_TYPES.PASS_RENEWED : 'PASS_PURCHASED',
            title: isRenewal ? 'Bus Pass Renewed' : 'Bus Pass Purchased',
            message: `Pass ${busPass.passReference} (${plan.name}) payment succeeded.`,
            metadata: { busPassId: busPass.id, passReference: busPass.passReference }
          },
          { transaction }
        );

        await this.outbox.enqueue(
          {
            aggregateType: 'BusPass',
            aggregateId: busPass.id,
            eventType: isRenewal ? EVENT_TYPES.PASS_RENEWED : 'PASS_PURCHASED',
            payload: {
              busPassId: busPass.id,
              passReference: busPass.passReference,
              paymentId: payment.id,
              userId: busPass.userId,
              amountMinor: Number(payment.amountMinor),
              currency: payment.currency
            },
            correlationId
          },
          { transaction }
        );

        return { payment, busPass, idempotent: false, duplicateIgnored: false, reconciledAction: 'PASS_CONFIRMED' };
      }

      return { payment, idempotent: false, duplicateIgnored: false, reconciledAction };
    });
  }

  async getPaymentById(user, paymentId) {
    const payment = await this.payments.findByIdWithDetails(paymentId);
    if (!payment) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Payment not found', { code: 'PAYMENT_NOT_FOUND' });
    }
    if (user.role !== USER_ROLES.ADMIN && payment.userId !== user.id) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Access denied to this payment', {
        code: 'PAYMENT_ACCESS_FORBIDDEN'
      });
    }
    return payment;
  }

  async listMyPayments(userId, query) {
    return this.payments.listByUser(userId, query);
  }

  async requestRefund(user, { bookingId, reason }, actorContext = {}) {
    return sequelize.transaction(async (transaction) => {
      const booking = await Booking.findByPk(bookingId, {
        lock: transaction.LOCK.UPDATE,
        transaction
      });
      if (!booking) {
        throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Booking not found', { code: 'BOOKING_NOT_FOUND' });
      }
      if (booking.userId !== user.id && user.role !== USER_ROLES.ADMIN) {
        throw new ApiError(HTTP_STATUS.FORBIDDEN, 'You can only request refunds for your own bookings', {
          code: 'BOOKING_ACCESS_FORBIDDEN'
        });
      }
      if (booking.status !== BOOKING_STATUS.CONFIRMED) {
        throw new ApiError(
          HTTP_STATUS.CONFLICT,
          `Only CONFIRMED bookings are eligible for refund requests (current: ${booking.status})`,
          { code: 'REFUND_NOT_ELIGIBLE' }
        );
      }

      const trip = await Trip.findByPk(booking.tripId, {
        lock: transaction.LOCK.UPDATE,
        transaction
      });
      if (await Ticket.count({ where: { bookingId: booking.id, status: TICKET_STATUS.USED }, transaction })) {
        throw new ApiError(409, 'This booking has already been used for boarding', { code: 'ALREADY_BOARDED' });
      }
      if (user.role !== USER_ROLES.ADMIN && trip && new Date(trip.departureTime).getTime() <= Date.now()) {
        throw new ApiError(HTTP_STATUS.CONFLICT, 'Cannot request standard refund after trip departure', {
          code: 'TRIP_ALREADY_DEPARTED'
        });
      }

      const payment = await Payment.findOne({
        where: { bookingId: booking.id, status: PAYMENT_STATUS.SUCCEEDED },
        transaction
      });
      if (!payment) {
        throw new ApiError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'No succeeded payment found for booking', {
          code: 'PAYMENT_NOT_FOUND'
        });
      }

      assertValidBookingTransition(booking.status, BOOKING_STATUS.REFUND_PENDING);

      await booking.update({ status: BOOKING_STATUS.REFUND_PENDING, cancelledAt: new Date() }, { transaction });
      await BookingSeat.update({ isActiveLock: false }, { where: { bookingId: booking.id }, transaction });
      await TripSeat.update(
        { status: SEAT_STATUS.AVAILABLE, reservedByBookingId: null, reservedUntil: null },
        { where: { tripId: booking.tripId, reservedByBookingId: booking.id }, transaction }
      );
      if (trip) {
        const availableSeats = await TripSeat.count({
          where: { tripId: trip.id, status: SEAT_STATUS.AVAILABLE },
          transaction
        });
        await trip.update({ availableSeats }, { transaction });
      }
      await Ticket.update(
        { status: TICKET_STATUS.REVOKED, revokedAt: new Date() },
        { where: { bookingId: booking.id, status: { [Op.ne]: TICKET_STATUS.REVOKED } }, transaction }
      );

      const refund = await Refund.create(
        {
          refundReference: generateId('rfd'),
          bookingId: booking.id,
          paymentId: payment.id,
          requestedBy: booking.userId,
          amountMinor: booking.totalAmountMinor,
          currency: booking.currency,
          reason,
          status: REFUND_STATUS.REQUESTED
        },
        { transaction }
      );

      await Notification.create(
        {
          userId: booking.userId,
          channel: 'IN_APP',
          eventType: 'REFUND_REQUESTED',
          title: 'Refund Request Submitted',
          message: `Refund ${refund.refundReference} for booking ${booking.bookingReference} is awaiting review.`,
          metadata: { refundId: refund.id, bookingId: booking.id }
        },
        { transaction }
      );

      await this.auditLogs.record(
        {
          actorUserId: user.id,
          actorRole: user.role,
          action: 'REFUND_REQUESTED',
          entityType: 'Refund',
          entityId: refund.id,
          afterState: { bookingId: booking.id, amountMinor: Number(refund.amountMinor), reason },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );

      return refund;
    });
  }

  async listMyRefunds(userId, query) {
    return this.refunds.listByUser(userId, query);
  }

  async listAllRefunds(query) {
    return this.refunds.listAllAdmin(query);
  }

  async adminProcessRefund(adminUser, refundId, { action, note = '' }, actorContext = {}) {
    // Commit a single claim BEFORE contacting Chapa. Unknown network outcomes require reconciliation.
    let verifiedRefund;
    if (this.provider instanceof ChapaPaymentProvider && action !== 'REJECT') {
      const current = await Refund.findByPk(refundId);
      if (!current) throw new ApiError(404, 'Refund not found');
      const original = await Payment.findByPk(current.paymentId);
      if (original?.provider !== 'chapa' || original.status !== PAYMENT_STATUS.SUCCEEDED ||
          original.bookingId !== current.bookingId || original.currency !== current.currency ||
          Number(original.amountMinor) !== Number(current.amountMinor)) {
        throw new ApiError(409, 'Review the original payment before refunding');
      }
      if (current.status === REFUND_STATUS.PROCESSING) {
        if (!current.providerRefundRef) throw new ApiError(409, 'Reconcile this submission with Chapa before continuing');
        verifiedRefund = await this.provider.verifyRefund(current.providerRefundRef);
        if (verifiedRefund.status !== PAYMENT_STATUS.REFUNDED) return current;
      } else {
        const [claimed] = await Refund.update({ status: REFUND_STATUS.PROCESSING, reviewedBy: adminUser.id }, {
          where: { id: refundId, status: [REFUND_STATUS.REQUESTED, REFUND_STATUS.APPROVED], providerRefundRef: null }
        });
        if (!claimed) throw new ApiError(409, 'Refund already claimed');
        const result = await this.provider.refundPayment({
          providerTransactionRef: original.providerTransactionRef,
          amountMinor: Number(current.amountMinor), reason: current.reason
        });
        await Refund.update({ providerRefundRef: result.providerRefundRef }, { where: { id: refundId } });
        return Refund.findByPk(refundId);
      }
    }
    return sequelize.transaction(async (transaction) => {
      const refund = await Refund.findByPk(refundId, {
        lock: transaction.LOCK.UPDATE,
        transaction
      });
      if (!refund) {
        throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Refund not found', { code: 'REFUND_NOT_FOUND' });
      }
      if (verifiedRefund ? (refund.status !== REFUND_STATUS.PROCESSING || refund.providerRefundRef !== verifiedRefund.providerRefundRef)
        : ![REFUND_STATUS.REQUESTED, REFUND_STATUS.APPROVED].includes(refund.status)) {
        throw new ApiError(
          HTTP_STATUS.CONFLICT,
          `Refund is already finalized in status ${refund.status}`,
          { code: 'REFUND_ALREADY_PROCESSED' }
        );
      }

      const booking = await Booking.findByPk(refund.bookingId, {
        lock: transaction.LOCK.UPDATE,
        transaction
      });
      const payment = await Payment.findByPk(refund.paymentId, {
        lock: transaction.LOCK.UPDATE,
        transaction
      });

      if (action === 'REJECT') {
        if (refund.status === REFUND_STATUS.APPROVED || payment?.metadata?.latePaymentReconciliation || !booking?.cancelledAt) {
          throw new ApiError(409, 'Automatic refunds require settlement');
        }
        if (booking.status === BOOKING_STATUS.REFUND_PENDING) {
          await booking.update({ status: BOOKING_STATUS.CANCELLED }, { transaction });
        }
        await refund.update(
          {
            status: REFUND_STATUS.REJECTED,
            reviewedBy: adminUser.id,
            processedAt: new Date()
          },
          { transaction }
        );
        await Notification.create(
          {
            userId: refund.requestedBy,
            channel: 'IN_APP',
            eventType: 'REFUND_REJECTED',
            title: 'Refund Request Declined',
            message: `Refund ${refund.refundReference} was declined. ${note || ''}`.trim(),
            metadata: { refundId: refund.id, note }
          },
          { transaction }
        );
        await this.auditLogs.record(
          {
            actorUserId: adminUser.id,
            actorRole: adminUser.role,
            action: 'REFUND_REJECTED',
            entityType: 'Refund',
            entityId: refund.id,
            afterState: { note },
            correlationId: actorContext.correlationId
          },
          { transaction }
        );
        return refund;
      }

      if (payment?.provider !== env.paymentProvider) throw new ApiError(409, 'Payment provider mismatch');
      const gatewayResult = verifiedRefund || await this.provider.refundPayment({
        providerTransactionRef: payment.providerTransactionRef,
        amountMinor: Number(refund.amountMinor),
        currency: refund.currency,
        reason: refund.reason
      });

      await refund.update(
        {
          status: REFUND_STATUS.COMPLETED,
          reviewedBy: adminUser.id,
          providerRefundRef: gatewayResult.providerRefundRef,
          processedAt: new Date()
        },
        { transaction }
      );

      if (payment) {
        await payment.update({ status: PAYMENT_STATUS.REFUNDED }, { transaction });
      }
      if (booking && booking.status === BOOKING_STATUS.REFUND_PENDING) {
        assertValidBookingTransition(booking.status, BOOKING_STATUS.REFUNDED);
        await booking.update({ status: BOOKING_STATUS.REFUNDED }, { transaction });
      }

      await Notification.create(
        {
          userId: refund.requestedBy,
          channel: 'IN_APP',
          eventType: 'REFUND_PROCESSED',
          title: 'Refund Processed',
          message: `Refund ${refund.refundReference} (${refund.currency} ${(Number(refund.amountMinor) / 100).toFixed(2)}) has been processed.`,
          metadata: { refundId: refund.id, providerRefundRef: gatewayResult.providerRefundRef }
        },
        { transaction }
      );

      await this.auditLogs.record(
        {
          actorUserId: adminUser.id,
          actorRole: adminUser.role,
          action: 'REFUND_PROCESSED',
          entityType: 'Refund',
          entityId: refund.id,
          afterState: { providerRefundRef: gatewayResult.providerRefundRef, note },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );

      await this.outbox.enqueue(
        {
          aggregateType: 'Refund',
          aggregateId: refund.id,
          eventType: 'REFUND_PROCESSED',
          payload: {
            refundId: refund.id,
            refundReference: refund.refundReference,
            bookingId: refund.bookingId,
            userId: refund.requestedBy,
            amountMinor: Number(refund.amountMinor),
            currency: refund.currency
          },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );

      return refund;
    });
  }
}

export const paymentService = new PaymentService();
