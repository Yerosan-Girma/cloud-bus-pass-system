import crypto from 'node:crypto';
import { Op } from 'sequelize';
import {
  sequelize,
  Ticket,
  TicketValidation,
  Booking,
  Trip,
  Notification,
  OperatorStaff
} from '../../models/index.js';
import { ticketRepository } from '../../repositories/ticket.repository.js';
import { operatorRepository } from '../../repositories/operator.repository.js';
import { auditLogRepository } from '../../repositories/auditLog.repository.js';
import { outboxRepository } from '../../repositories/outbox.repository.js';
import { s3Service } from '../../integrations/aws/s3.service.js';
import { signQrPayload, verifyQrPayload, generateQRDataUrl } from '../../utils/generateQR.js';
import { generateTicketPdfBuffer } from '../../utils/pdfGenerator.js';
import { ApiError } from '../../utils/ApiError.js';
import { env } from '../../config/environment.js';
import { logger } from '../../config/logger.js';
import {
  HTTP_STATUS,
  USER_ROLES,
  TICKET_STATUS,
  BOOKING_STATUS,
  EVENT_TYPES
} from '../../constants/index.js';

function getQrSecret() {
  return process.env.QR_SIGNING_SECRET || env.jwt.accessSecret;
}

export function buildSignedTicketQr(ticket) {
  return signQrPayload(
    {
      typ: 'TICKET',
      tid: ticket.tokenId,
      ref: ticket.ticketReference
    },
    getQrSecret()
  );
}

export class TicketService {
  constructor({
    tickets = ticketRepository,
    operators = operatorRepository,
    auditLogs = auditLogRepository,
    outbox = outboxRepository,
    s3 = s3Service
  } = {}) {
    this.tickets = tickets;
    this.operators = operators;
    this.auditLogs = auditLogs;
    this.outbox = outbox;
    this.s3 = s3;
  }

  async assertTicketReadAccess(user, ticket) {
    if (user.role === USER_ROLES.ADMIN) return;
    if (ticket.userId === user.id) return;

    if (user.role === USER_ROLES.OPERATOR || user.role === USER_ROLES.INSPECTOR) {
      const trip = ticket.trip || (await Trip.findByPk(ticket.tripId));
      if (trip) {
        if (trip.inspectorUserId === user.id) return;
        const ops = await this.operators.findForUser(user.id);
        if (ops.some((op) => op.id === trip.operatorId)) return;
      }
    }

    throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Access denied to this ticket', {
      code: 'TICKET_ACCESS_FORBIDDEN'
    });
  }

  async assertInspectorTripScope(inspectorUser, tripId) {
    if (inspectorUser.role === USER_ROLES.ADMIN) return;

    const trip = await Trip.findByPk(tripId);
    if (!trip) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Trip not found for ticket validation', {
        code: 'TRIP_NOT_FOUND'
      });
    }

    if (trip.inspectorUserId === inspectorUser.id) return;

    const ops = await this.operators.findForUser(inspectorUser.id);
    if (ops.some((op) => op.id === trip.operatorId)) return;

    const staff = await OperatorStaff.findOne({
      where: { userId: inspectorUser.id, operatorId: trip.operatorId, isActive: true }
    });
    if (staff) return;

    throw new ApiError(
      HTTP_STATUS.FORBIDDEN,
      'Inspector is not assigned or authorized for this trip/operator',
      { code: 'INSPECTOR_SCOPE_FORBIDDEN' }
    );
  }

  async generateTicketPdfAndStore(ticketId, { correlationId = null } = {}) {
    const ticket = await this.tickets.findByIdWithDetails(ticketId);
    if (!ticket) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Ticket not found', { code: 'TICKET_NOT_FOUND' });
    }
    if (ticket.status === TICKET_STATUS.REVOKED) {
      return { ticket, skipped: true, reason: 'TICKET_REVOKED' };
    }

    if (ticket.pdfS3Key) return { ticket, pdfS3Key: ticket.pdfS3Key, skipped: true };
    const qrToken = buildSignedTicketQr(ticket);
    const pdfBuffer = await generateTicketPdfBuffer({
      ticket,
      booking: ticket.booking,
      trip: ticket.trip,
      qrToken
    });

    const s3Key = `tickets/${ticket.userId}/${ticket.bookingId}/${ticket.ticketReference}-v${ticket.reissueCount}.pdf`;
    await this.s3.putObject({
      bucket: env.aws.s3TicketBucket,
      key: s3Key,
      body: pdfBuffer,
      contentType: 'application/pdf'
    });

    const nextStatus =
      ticket.status === TICKET_STATUS.PENDING_GENERATION ? TICKET_STATUS.ACTIVE : ticket.status;

    // Do not overwrite a newer reissue, revocation or scan while S3 was uploading.
    await sequelize.transaction(async (transaction) => {
      const [updated] = await Ticket.update({ pdfS3Key: s3Key, status: nextStatus }, {
        where: { id: ticket.id, tokenId: ticket.tokenId, status: ticket.status, pdfS3Key: null },
        transaction
      });
      if (!updated) return;
      await this.outbox.enqueue({
      aggregateType: 'Ticket',
      aggregateId: ticket.id,
      eventType: EVENT_TYPES.TICKET_GENERATED,
      payload: {
        ticketId: ticket.id,
        ticketReference: ticket.ticketReference,
        bookingId: ticket.bookingId,
        userId: ticket.userId,
        pdfS3Key: s3Key
      },
      correlationId
      }, { transaction });
    });

    return { ticket: await this.tickets.findByIdWithDetails(ticket.id), pdfS3Key: s3Key };
  }

  async getMyTickets(userId, query) {
    const result = await this.tickets.listByUser(userId, query);
    const items = await Promise.all(
      result.items.map(async (t) => {
        const qrToken = buildSignedTicketQr(t);
        const qrDataUrl = await generateQRDataUrl(qrToken);
        return { ...t.toJSON(), qrToken, qrDataUrl };
      })
    );
    return { items, meta: result.meta };
  }

  async getTicketById(user, ticketId) {
    const ticket = await this.tickets.findByIdWithDetails(ticketId);
    if (!ticket) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Ticket not found', { code: 'TICKET_NOT_FOUND' });
    }
    await this.assertTicketReadAccess(user, ticket);

    const qrToken = buildSignedTicketQr(ticket);
    const qrDataUrl = await generateQRDataUrl(qrToken);

    return { ticket, qrToken, qrDataUrl };
  }

  async getTicketDownloadUrl(user, ticketId) {
    let ticket = await this.tickets.findByIdWithDetails(ticketId);
    if (!ticket) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Ticket not found', { code: 'TICKET_NOT_FOUND' });
    }
    await this.assertTicketReadAccess(user, ticket);

    if (ticket.status === TICKET_STATUS.REVOKED) {
      throw new ApiError(HTTP_STATUS.CONFLICT, 'Cannot download a revoked ticket', {
        code: 'TICKET_REVOKED'
      });
    }

    if (!ticket.pdfS3Key) {
      try {
        const generated = await this.generateTicketPdfAndStore(ticket.id);
        ticket = generated.ticket;
      } catch (err) {
        logger.warn('On-demand ticket PDF S3 storage failed; PDF streaming fallback remains available', {
          ticketId: ticket.id,
          error: err.message
        });
      }
    }

    let downloadUrl = null;
    if (ticket.pdfS3Key) {
      try {
        downloadUrl = await this.s3.createPresignedDownloadUrl({
          bucket: env.aws.s3TicketBucket,
          key: ticket.pdfS3Key,
          expiresIn: 300
        });
      } catch (err) {
        logger.warn('Failed to create presigned S3 URL', { ticketId: ticket.id, error: err.message });
      }
    }

    return {
      ticketId: ticket.id,
      ticketReference: ticket.ticketReference,
      status: ticket.status,
      pdfS3Key: ticket.pdfS3Key,
      downloadUrl,
      directPdfPath: `/api/v1/tickets/${ticket.id}/pdf`,
      expiresInSeconds: downloadUrl ? 300 : null
    };
  }

  async renderTicketPdfDirect(user, ticketId) {
    const ticket = await this.tickets.findByIdWithDetails(ticketId);
    if (!ticket) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Ticket not found', { code: 'TICKET_NOT_FOUND' });
    }
    await this.assertTicketReadAccess(user, ticket);
    if (ticket.status === TICKET_STATUS.REVOKED) {
      throw new ApiError(HTTP_STATUS.CONFLICT, 'Ticket has been revoked', {
        code: 'TICKET_REVOKED'
      });
    }

    if (ticket.pdfS3Key && this.s3.getObjectBuffer) {
      try {
        const buffer = await this.s3.getObjectBuffer({
          bucket: env.aws.s3TicketBucket,
          key: ticket.pdfS3Key
        });
        return { buffer, filename: `${ticket.ticketReference}.pdf` };
      } catch {
        // Fallback to direct PDF rendering if S3 object unavailable
      }
    }

    const qrToken = buildSignedTicketQr(ticket);
    const buffer = await generateTicketPdfBuffer({
      ticket,
      booking: ticket.booking,
      trip: ticket.trip,
      qrToken
    });
    return { buffer, filename: `${ticket.ticketReference}.pdf` };
  }

  async recordFailedValidation({
    ticketId = null,
    tripId = null,
    inspectorId,
    tokenIdPresented = null,
    validationResult,
    failureReason,
    deviceInfo = null,
    correlationId = null,
    notifyUserId = null
  }) {
    await TicketValidation.create({
      ticketId,
      tripId,
      inspectorId,
      tokenIdPresented,
      validationResult,
      failureReason,
      deviceInfo,
      validatedAt: new Date()
    });

    await this.outbox.enqueue({
      aggregateType: 'Ticket',
      aggregateId: String(ticketId || tokenIdPresented || 'unknown'),
      eventType: EVENT_TYPES.TICKET_VALIDATED,
      payload: {
        ticketId,
        tripId,
        inspectorId,
        validationResult,
        failureReason
      },
      correlationId
    });

    if (notifyUserId && validationResult === 'ALREADY_USED') {
      await Notification.create({
        userId: notifyUserId,
        channel: 'IN_APP',
        eventType: 'DUPLICATE_TICKET_SCAN_ALERT',
        title: 'Duplicate Ticket Scan Alert',
        message: `A previously used ticket was scanned again (${failureReason}).`,
        metadata: { ticketId, tripId, inspectorId }
      });
    }
  }

  /**
   * Atomically validates and marks a single-use ticket as USED inside PostgreSQL.
   * Rejects forged QR signatures, reissued/revoked tokens, expired tickets, and duplicate scans.
   */
  async validateTicket(inspectorUser, payload, actorContext = {}) {
    let presentedTokenId = null;
    let presentedReference = payload.ticketReference || null;

    if (payload.qrToken) {
      const verified = verifyQrPayload(payload.qrToken, getQrSecret());
      if (!verified.valid) {
        await this.recordFailedValidation({
          tripId: payload.tripId || null,
          inspectorId: inspectorUser.id,
          validationResult: 'INVALID',
          failureReason: verified.reason,
          deviceInfo: payload.deviceInfo,
          correlationId: actorContext.correlationId
        });
        throw new ApiError(HTTP_STATUS.BAD_REQUEST, verified.reason, {
          code: 'INVALID_QR_TOKEN'
        });
      }
      if (verified.payload?.typ !== 'TICKET' || !verified.payload?.tid) {
        throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'QR code is not a valid boarding ticket', {
          code: 'INVALID_QR_TYPE'
        });
      }
      presentedTokenId = verified.payload.tid;
      presentedReference = presentedReference || verified.payload.ref || null;
    }

    let lookupTicket = null;
    if (presentedTokenId) {
      lookupTicket = await this.tickets.findByTokenId(presentedTokenId);
    } else if (presentedReference) {
      lookupTicket = await this.tickets.findByReference(presentedReference);
    }

    if (!lookupTicket) {
      await this.recordFailedValidation({
        tripId: payload.tripId || null,
        inspectorId: inspectorUser.id,
        tokenIdPresented: presentedTokenId || presentedReference,
        validationResult: 'INVALID',
        failureReason: 'Ticket not found or token superseded by reissue',
        deviceInfo: payload.deviceInfo,
        correlationId: actorContext.correlationId
      });
      throw new ApiError(
        HTTP_STATUS.NOT_FOUND,
        'Ticket not found or QR token was invalidated by reissue',
        { code: 'TICKET_NOT_FOUND' }
      );
    }

    await this.assertInspectorTripScope(inspectorUser, lookupTicket.tripId);

    if (payload.tripId && payload.tripId !== lookupTicket.tripId) {
      await this.recordFailedValidation({
        ticketId: lookupTicket.id,
        tripId: payload.tripId,
        inspectorId: inspectorUser.id,
        tokenIdPresented: presentedTokenId || presentedReference,
        validationResult: 'WRONG_TRIP',
        failureReason: `Ticket belongs to trip ${lookupTicket.tripId}, not ${payload.tripId}`,
        deviceInfo: payload.deviceInfo,
        correlationId: actorContext.correlationId
      });
      throw new ApiError(HTTP_STATUS.CONFLICT, 'Ticket does not belong to the selected trip', {
        code: 'WRONG_TRIP'
      });
    }

    const txOutcome = await sequelize.transaction(async (transaction) => {
      const trip = await Trip.findByPk(lookupTicket.tripId, { transaction, lock: transaction.LOCK.SHARE });
      if (!trip || !['SCHEDULED', 'BOARDING'].includes(trip.status) || trip.arrivalTime.getTime() <= Date.now()) {
        throw new ApiError(409, 'Trip is closed for boarding', { code: 'TRIP_CLOSED' });
      }
      const ticket = await Ticket.findByPk(lookupTicket.id, {
        lock: transaction.LOCK.UPDATE,
        transaction
      });

      const booking = await Booking.findByPk(ticket.bookingId, { transaction });
      const now = new Date();

      if (ticket.tripId !== lookupTicket.tripId || (presentedTokenId && ticket.tokenId !== presentedTokenId)) {
        return {
          ok: false,
          httpStatus: HTTP_STATUS.CONFLICT,
          code: 'TICKET_TOKEN_SUPERSEDED',
          validationResult: 'REVOKED',
          reason: 'Old QR token invalidated after ticket reissue',
          ticket
        };
      }

      if (!booking || booking.status !== BOOKING_STATUS.CONFIRMED) {
        return {
          ok: false,
          httpStatus: HTTP_STATUS.CONFLICT,
          code: 'BOOKING_NOT_CONFIRMED',
          validationResult: 'REVOKED',
          reason: `Booking status is ${booking?.status || 'UNKNOWN'}`,
          ticket
        };
      }

      if (ticket.status === TICKET_STATUS.REVOKED) {
        return {
          ok: false,
          httpStatus: HTTP_STATUS.CONFLICT,
          code: 'TICKET_REVOKED',
          validationResult: 'REVOKED',
          reason: 'Ticket has been revoked',
          ticket
        };
      }

      if (ticket.status === TICKET_STATUS.USED) {
        return {
          ok: false,
          httpStatus: HTTP_STATUS.CONFLICT,
          code: 'TICKET_ALREADY_USED',
          validationResult: 'ALREADY_USED',
          reason: `Ticket already scanned at ${ticket.usedAt ? new Date(ticket.usedAt).toISOString() : 'earlier'}`,
          ticket
        };
      }

      if (ticket.status === TICKET_STATUS.EXPIRED || new Date(ticket.expiresAt).getTime() <= now.getTime()) {
        await ticket.update({ status: TICKET_STATUS.EXPIRED }, { transaction });
        return {
          ok: false,
          httpStatus: HTTP_STATUS.CONFLICT,
          code: 'TICKET_EXPIRED',
          validationResult: 'EXPIRED',
          reason: 'Ticket validity period has expired',
          ticket
        };
      }

      await ticket.update({ status: TICKET_STATUS.USED, usedAt: now }, { transaction });

      const validation = await TicketValidation.create(
        {
          ticketId: ticket.id,
          tripId: ticket.tripId,
          inspectorId: inspectorUser.id,
          tokenIdPresented: presentedTokenId || ticket.ticketReference,
          validationResult: 'VALID',
          deviceInfo: payload.deviceInfo || null,
          validatedAt: now
        },
        { transaction }
      );

      await this.auditLogs.record(
        {
          actorUserId: inspectorUser.id,
          actorRole: inspectorUser.role,
          action: 'TICKET_VALIDATED',
          entityType: 'Ticket',
          entityId: ticket.id,
          afterState: {
            ticketReference: ticket.ticketReference,
            tripId: ticket.tripId,
            validationResult: 'VALID',
            validatedAt: now
          },
          ipAddress: actorContext.ipAddress,
          userAgent: actorContext.userAgent,
          correlationId: actorContext.correlationId
        },
        { transaction }
      );

      await this.outbox.enqueue(
        {
          aggregateType: 'Ticket',
          aggregateId: ticket.id,
          eventType: EVENT_TYPES.TICKET_VALIDATED,
          payload: {
            ticketId: ticket.id,
            ticketReference: ticket.ticketReference,
            tripId: ticket.tripId,
            inspectorId: inspectorUser.id,
            validationResult: 'VALID',
            validatedAt: now.toISOString()
          },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );

      return { ok: true, ticket, validation };
    });

    if (!txOutcome.ok) {
      await this.recordFailedValidation({
        ticketId: txOutcome.ticket.id,
        tripId: txOutcome.ticket.tripId,
        inspectorId: inspectorUser.id,
        tokenIdPresented: presentedTokenId || presentedReference,
        validationResult: txOutcome.validationResult,
        failureReason: txOutcome.reason,
        deviceInfo: payload.deviceInfo,
        correlationId: actorContext.correlationId,
        notifyUserId: txOutcome.ticket.userId
      });

      throw new ApiError(txOutcome.httpStatus, txOutcome.reason, {
        code: txOutcome.code,
        errors: [
          {
            validationResult: txOutcome.validationResult,
            ticketReference: txOutcome.ticket.ticketReference,
            status: txOutcome.ticket.status
          }
        ]
      });
    }

    const detailedTicket = await this.tickets.findByIdWithDetails(txOutcome.ticket.id);
    return {
      valid: true,
      validationResult: 'VALID',
      ticket: detailedTicket,
      validation: txOutcome.validation
    };
  }

  /**
   * Reissues a ticket by rotating its cryptographic tokenId so any previously downloaded
   * QR code is permanently invalidated.
   */
  async reissueTicket(user, ticketId, reason, actorContext = {}) {
    await sequelize.transaction(async (transaction) => {
      const ticket = await Ticket.findByPk(ticketId, {
        lock: transaction.LOCK.UPDATE,
        transaction
      });
      if (!ticket) {
        throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Ticket not found', { code: 'TICKET_NOT_FOUND' });
      }
      await this.assertTicketReadAccess(user, ticket);

      if ([TICKET_STATUS.USED, TICKET_STATUS.REVOKED, TICKET_STATUS.EXPIRED].includes(ticket.status)) {
        throw new ApiError(
          HTTP_STATUS.CONFLICT,
          `Cannot reissue ticket in status ${ticket.status}`,
          { code: 'TICKET_NOT_REISSUABLE' }
        );
      }

      const oldTokenPrefix = ticket.tokenId.slice(0, 8);
      const nextTokenId = crypto.randomBytes(24).toString('base64url');
      const nextHash = crypto.createHash('sha256').update(nextTokenId).digest('hex');

      await ticket.update(
        {
          tokenId: nextTokenId,
          qrTokenHash: nextHash,
          pdfS3Key: null,
          status: TICKET_STATUS.PENDING_GENERATION,
          reissueCount: Number(ticket.reissueCount || 0) + 1
        },
        { transaction }
      );

      await this.auditLogs.record(
        {
          actorUserId: user.id,
          actorRole: user.role,
          action: 'TICKET_REISSUED',
          entityType: 'Ticket',
          entityId: ticket.id,
          beforeState: { tokenPrefix: oldTokenPrefix, reissueCount: ticket.reissueCount - 1 },
          afterState: { reason, reissueCount: ticket.reissueCount },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );

      await this.outbox.enqueue(
        {
          aggregateType: 'Ticket',
          aggregateId: ticket.id,
          eventType: 'TICKET_REISSUED',
          payload: {
            ticketId: ticket.id,
            bookingId: ticket.bookingId,
            userId: ticket.userId,
            reissueCount: ticket.reissueCount
          },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );
    });

    try {
      await this.generateTicketPdfAndStore(ticketId, { correlationId: actorContext.correlationId });
    } catch (err) {
      logger.warn('Reissued ticket PDF generation deferred to worker', { ticketId, error: err.message });
    }

    return this.getTicketById(user, ticketId);
  }

  async listInspectorHistory(inspectorUser, query) {
    if (query.tripId) {
      await this.assertInspectorTripScope(inspectorUser, query.tripId);
    }
    return this.tickets.listValidationsByInspector(inspectorUser.id, {
      tripId: query.tripId || null,
      limit: Number(query.limit || 50)
    });
  }
}

export const ticketService = new TicketService();
