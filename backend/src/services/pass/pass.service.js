import crypto from 'node:crypto';
import { Op, UniqueConstraintError } from 'sequelize';
import {
  sequelize,
  BusPassPlan,
  BusPass,
  PassUsage,
  Payment,
  Trip,
  OperatorStaff,
  Notification
} from '../../models/index.js';
import { busPassRepository } from '../../repositories/busPass.repository.js';
import { operatorRepository } from '../../repositories/operator.repository.js';
import { auditLogRepository } from '../../repositories/auditLog.repository.js';
import { outboxRepository } from '../../repositories/outbox.repository.js';
import { paymentService } from '../payment/payment.service.js';
import { s3Service } from '../../integrations/aws/s3.service.js';
import { signQrPayload, verifyQrPayload, generateQRDataUrl } from '../../utils/generateQR.js';
import { generatePassPdfBuffer } from '../../utils/pdfGenerator.js';
import { ApiError } from '../../utils/ApiError.js';
import { generateId } from '../../utils/generateId.js';
import { env } from '../../config/environment.js';
import { logger } from '../../config/logger.js';
import {
  HTTP_STATUS,
  USER_ROLES,
  PASS_STATUS,
  PAYMENT_STATUS
} from '../../constants/index.js';

function getPassQrSecret() {
  return process.env.QR_SIGNING_SECRET || env.jwt.accessSecret;
}

export function buildSignedPassQr(busPass) {
  return signQrPayload(
    {
      typ: 'PASS',
      tid: busPass.tokenId,
      ref: busPass.passReference
    },
    getPassQrSecret()
  );
}

export class PassService {
  constructor({
    passes = busPassRepository,
    operators = operatorRepository,
    auditLogs = auditLogRepository,
    outbox = outboxRepository,
    payments = paymentService,
    s3 = s3Service
  } = {}) {
    this.passes = passes;
    this.operators = operators;
    this.auditLogs = auditLogs;
    this.outbox = outbox;
    this.payments = payments;
    this.s3 = s3;
  }

  async listPlans(filters) {
    return this.passes.listActivePlans(filters);
  }

  async createPlan(user, payload, actorContext = {}) {
    let operatorId = payload.operatorId || null;
    if (user.role === USER_ROLES.OPERATOR) {
      const ops = await this.operators.findForUser(user.id);
      if (ops.length === 0) {
        throw new ApiError(HTTP_STATUS.FORBIDDEN, 'No operator profile linked to this user', {
          code: 'OPERATOR_NOT_LINKED'
        });
      }
      if (operatorId && !ops.some((op) => op.id === operatorId)) {
        throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Cannot create pass plan for another operator', {
          code: 'OPERATOR_SCOPE_FORBIDDEN'
        });
      }
      operatorId = operatorId || ops[0].id;
    }

    const plan = await BusPassPlan.create({
      ...payload,
      operatorId,
      code: payload.code ? payload.code.toUpperCase() : generateId('plan').toUpperCase(),
      isActive: true
    });

    await this.auditLogs.record({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'PASS_PLAN_CREATED',
      entityType: 'BusPassPlan',
      entityId: plan.id,
      afterState: { name: plan.name, planType: plan.planType, priceMinor: Number(plan.priceMinor) },
      correlationId: actorContext.correlationId
    });

    return plan;
  }

  async purchasePass(user, { planId, idempotencyKey, simulateOutcome = 'SUCCEEDED' }, actorContext = {}) {
    const existingPayment = await this.payments.payments.findByIdempotencyKey(idempotencyKey);
    if (existingPayment) {
      if (existingPayment.userId !== user.id || !existingPayment.busPassId || existingPayment.metadata?.renewal) {
        throw new ApiError(HTTP_STATUS.CONFLICT, 'Idempotency key belongs to another user', {
          code: 'IDEMPOTENCY_CONFLICT'
        });
      }
      const existingPass = await this.passes.findByIdWithDetails(existingPayment.busPassId);
      if (existingPass?.planId !== planId) {
        throw new ApiError(409, 'Different pass plan for this key', { code: 'IDEMPOTENCY_CONFLICT' });
      }
      return { busPass: existingPass, payment: existingPayment, idempotentReplay: true };
    }

    const plan = await this.passes.findPlanById(planId);
    if (!plan || !plan.isActive) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Bus pass plan not found or inactive', {
        code: 'PASS_PLAN_NOT_FOUND'
      });
    }

    const tokenId = crypto.randomBytes(24).toString('base64url');
    const qrTokenHash = crypto.createHash('sha256').update(tokenId).digest('hex');

    const createdPass = await BusPass.create({
      passReference: generateId('pas'),
      planId: plan.id,
      userId: user.id,
      operatorId: plan.operatorId,
      routeId: plan.routeId,
      tokenId,
      qrTokenHash,
      remainingRides: plan.maxRides ?? null,
      status: PASS_STATUS.INACTIVE
    });

    const paymentResult = await this.payments.initiatePayment(
      user,
      {
        busPassId: createdPass.id,
        idempotencyKey,
        simulateOutcome
      },
      actorContext
    );

    const busPass = await this.passes.findByIdWithDetails(createdPass.id);
    if (busPass.status === PASS_STATUS.ACTIVE && !busPass.documentS3Key) {
      await this.tryStorePassDocument(busPass);
    }

    return {
      busPass: await this.passes.findByIdWithDetails(createdPass.id),
      payment: paymentResult.payment,
      idempotentReplay: false
    };
  }

  async tryStorePassDocument(busPass) {
    try {
      const qrToken = buildSignedPassQr(busPass);
      const pdfBuffer = await generatePassPdfBuffer({
        busPass,
        plan: busPass.plan,
        user: busPass.user,
        qrToken
      });
      const key = `passes/${busPass.userId}/${busPass.passReference}.pdf`;
      await this.s3.putObject({
        bucket: env.aws.s3TicketBucket,
        key,
        body: pdfBuffer,
        contentType: 'application/pdf'
      });
      await busPass.update({ documentS3Key: key });
    } catch (err) {
      logger.warn('Failed to upload pass PDF to S3', { busPassId: busPass.id, error: err.message });
    }
  }

  async _hydratePass(pass, now = Date.now()) {
    if (pass.status === PASS_STATUS.ACTIVE && pass.expiresAt && new Date(pass.expiresAt).getTime() <= now) {
      // Recheck under the write lock in case a renewal committed after the query.
      await BusPass.update({ status: PASS_STATUS.EXPIRED }, {
        where: { id: pass.id, status: PASS_STATUS.ACTIVE, expiresAt: pass.expiresAt }
      });
      await pass.reload();
    }

    const hasSucceededPayment = (pass.payments || []).some((p) => p.status === PAYMENT_STATUS.SUCCEEDED);
    const qrReady = pass.status !== PASS_STATUS.INACTIVE || hasSucceededPayment;
    if (!qrReady) {
      return { ...pass.toJSON(), qrToken: null, qrDataUrl: null };
    }

    const qrToken = buildSignedPassQr(pass);
    const qrDataUrl = await generateQRDataUrl(qrToken);
    return { ...pass.toJSON(), qrToken, qrDataUrl };
  }

  async getMyPasses(userId, query) {
    const now = Date.now();
    const result = await this.passes.listByUser(userId, query);
    const items = await Promise.all(result.items.map((pass) => this._hydratePass(pass, now)));
    return { items, meta: result.meta };
  }

  async getPassById(user, passId) {
    let pass = await this.passes.findByIdWithDetails(passId);
    if (!pass) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Bus pass not found', { code: 'PASS_NOT_FOUND' });
    }
    if (pass.userId !== user.id && user.role !== USER_ROLES.ADMIN) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Access denied to this bus pass', {
        code: 'PASS_ACCESS_FORBIDDEN'
      });
    }
    if (pass.status === PASS_STATUS.ACTIVE && !pass.documentS3Key) {
      await this.tryStorePassDocument(pass);
      pass = await this.passes.findByIdWithDetails(passId);
    }
    return this._hydratePass(pass);
  }

  async activatePass(user, passId, actorContext = {}) {
    await sequelize.transaction(async (transaction) => {
      const busPass = await BusPass.findByPk(passId, {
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
      if (busPass.status !== PASS_STATUS.INACTIVE) {
        throw new ApiError(
          HTTP_STATUS.CONFLICT,
          `Pass cannot be activated from status ${busPass.status}`,
          { code: 'INVALID_PASS_STATE' }
        );
      }

      const paid = await Payment.findOne({
        where: { busPassId: busPass.id, status: PAYMENT_STATUS.SUCCEEDED },
        transaction
      });
      if (!paid) {
        throw new ApiError(HTTP_STATUS.PAYMENT_REQUIRED || HTTP_STATUS.CONFLICT, 'Bus pass must be paid before activation', {
          code: 'PASS_PAYMENT_REQUIRED'
        });
      }

      const plan = await BusPassPlan.findByPk(busPass.planId, { transaction });
      const now = new Date();
      const expiresAt = new Date(now.getTime() + plan.validityDays * 86400_000);

      await busPass.update(
        {
          status: PASS_STATUS.ACTIVE,
          activatedAt: now,
          expiresAt
        },
        { transaction }
      );

      await this.auditLogs.record(
        {
          actorUserId: user.id,
          actorRole: user.role,
          action: 'PASS_ACTIVATED',
          entityType: 'BusPass',
          entityId: busPass.id,
          afterState: { activatedAt: now, expiresAt },
          correlationId: actorContext.correlationId
        },
        { transaction }
      );
    });

    const refreshed = await this.passes.findByIdWithDetails(passId);
    await this.tryStorePassDocument(refreshed);
    return refreshed;
  }

  async renewPass(user, passId, { idempotencyKey, simulateOutcome = 'SUCCEEDED' }, actorContext = {}) {
    const busPass = await this.passes.findByIdWithDetails(passId);
    if (!busPass) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Bus pass not found', { code: 'PASS_NOT_FOUND' });
    }
    if (busPass.userId !== user.id && user.role !== USER_ROLES.ADMIN) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Access denied to renew this pass', {
        code: 'PASS_ACCESS_FORBIDDEN'
      });
    }
    if (busPass.status === PASS_STATUS.REVOKED) {
      throw new ApiError(HTTP_STATUS.CONFLICT, 'Revoked passes cannot be renewed', {
        code: 'PASS_REVOKED'
      });
    }

    const plan = busPass.plan;
    if (!plan || !plan.isActive) {
      throw new ApiError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'Pass plan is no longer active', {
        code: 'PASS_PLAN_INACTIVE'
      });
    }

    const result = await this.payments.initiatePayment(
      user, { busPassId: passId, idempotencyKey, simulateOutcome }, actorContext, { renewal: true }
    );
    return {
      busPass: await this.passes.findByIdWithDetails(passId),
      payment: result.payment,
      idempotentReplay: Boolean(result.idempotentReplay)
    };
  }

  /**
   * Atomically validates a bus pass and deducts 1 ride (for capped passes) with idempotency support.
   */
  async validatePass(inspectorUser, { qrToken, passReference, tripId = null, idempotencyKey = null }, actorContext = {}) {
    let presentedTokenId = null;
    let presentedRef = passReference || null;

    if (qrToken) {
      const verified = verifyQrPayload(qrToken, getPassQrSecret());
      if (!verified.valid || verified.payload?.typ !== 'PASS') {
        throw new ApiError(HTTP_STATUS.BAD_REQUEST, verified.reason || 'Invalid bus pass QR token', {
          code: 'INVALID_PASS_QR'
        });
      }
      presentedTokenId = verified.payload.tid;
      presentedRef = presentedRef || verified.payload.ref || null;
    }

    let trip = null;
    if (tripId) {
      trip = await Trip.findByPk(tripId);
      if (!trip) {
        throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Trip not found', { code: 'TRIP_NOT_FOUND' });
      }
      if (inspectorUser.role !== USER_ROLES.ADMIN && trip.inspectorUserId !== inspectorUser.id) {
        const ops = await this.operators.findForUser(inspectorUser.id);
        const staff = await OperatorStaff.findOne({
          where: { userId: inspectorUser.id, operatorId: trip.operatorId, isActive: true }
        });
        if (!ops.some((op) => op.id === trip.operatorId) && !staff) {
          throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Inspector not authorized for this trip', {
            code: 'INSPECTOR_SCOPE_FORBIDDEN'
          });
        }
      }
    }

    let expiredPassIdToPersist = null;

    try {
      const outcome = await sequelize.transaction(async (transaction) => {
        const busPass = presentedTokenId
          ? await this.passes.findByTokenId(presentedTokenId, { transaction, lock: true })
          : await this.passes.findByReference(presentedRef, { transaction, lock: true });

        if (!busPass) {
          throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Bus pass not found', { code: 'PASS_NOT_FOUND' });
        }

        if (!trip) {
          throw new ApiError(400, 'Select a trip for this pass', { code: 'TRIP_REQUIRED' });
        }
        if (idempotencyKey) {
          const usage = await PassUsage.findOne({ where: { idempotencyKey }, transaction });
          if (usage) {
            if (usage.busPassId !== busPass.id || usage.inspectorId !== inspectorUser.id || usage.tripId !== tripId) {
              throw new ApiError(409, 'Scan key already used', { code: 'IDEMPOTENCY_CONFLICT' });
            }
            return { valid: true, idempotentReplay: true, usage, busPass };
          }
        }
        if (busPass.status === PASS_STATUS.REVOKED) {
          throw new ApiError(HTTP_STATUS.CONFLICT, 'Bus pass has been revoked', { code: 'PASS_REVOKED' });
        }

        if (busPass.status === PASS_STATUS.INACTIVE) {
          throw new ApiError(HTTP_STATUS.CONFLICT, 'Bus pass has not been activated yet', {
            code: 'PASS_INACTIVE'
          });
        }

        const now = new Date();
        if (busPass.status === PASS_STATUS.EXPIRED || (busPass.expiresAt && new Date(busPass.expiresAt).getTime() <= now.getTime())) {
          expiredPassIdToPersist = busPass.id;
          throw new ApiError(HTTP_STATUS.CONFLICT, 'Bus pass has expired', { code: 'PASS_EXPIRED' });
        }

        if (trip) {
          await trip.reload({ transaction, lock: transaction.LOCK.SHARE });
          if (!['SCHEDULED', 'BOARDING'].includes(trip.status) || trip.arrivalTime.getTime() <= Date.now()) {
            throw new ApiError(409, 'Trip is closed for boarding', { code: 'TRIP_CLOSED' });
          }
          // The pass row is locked, so simultaneous scanners cannot both debit the same departure.
          if (await PassUsage.findOne({ where: { busPassId: busPass.id, tripId }, transaction })) {
            throw new ApiError(409, 'Pass already used on this departure', { code: 'DUPLICATE_BOARDING' });
          }
          if (busPass.operatorId && busPass.operatorId !== trip.operatorId) {
            throw new ApiError(HTTP_STATUS.CONFLICT, 'Bus pass is not valid for this operator', {
              code: 'PASS_OPERATOR_MISMATCH'
            });
          }
          if (busPass.routeId && busPass.routeId !== trip.routeId) {
            throw new ApiError(HTTP_STATUS.CONFLICT, 'Bus pass is restricted to a different route', {
              code: 'PASS_ROUTE_MISMATCH'
            });
          }
        }

        if (busPass.remainingRides !== null && Number(busPass.remainingRides) <= 0) {
          throw new ApiError(HTTP_STATUS.CONFLICT, 'Bus pass has zero remaining rides', {
            code: 'PASS_NO_RIDES_REMAINING'
          });
        }

        const nextRemaining = busPass.remainingRides !== null ? Number(busPass.remainingRides) - 1 : null;
        await busPass.update(
          {
            remainingRides: nextRemaining,
            lastUsedAt: now
          },
          { transaction }
        );

        const usage = await PassUsage.create(
          {
            busPassId: busPass.id,
            tripId: tripId || null,
            inspectorId: inspectorUser.id,
            idempotencyKey: idempotencyKey || generateId('pu'),
            ridesDeducted: 1,
            usedAt: now
          },
          { transaction }
        );

        await this.auditLogs.record(
          {
            actorUserId: inspectorUser.id,
            actorRole: inspectorUser.role,
            action: 'PASS_VALIDATED',
            entityType: 'BusPass',
            entityId: busPass.id,
            afterState: { remainingRides: nextRemaining, tripId },
            correlationId: actorContext.correlationId
          },
          { transaction }
        );

        await this.outbox.enqueue(
          {
            aggregateType: 'BusPass',
            aggregateId: busPass.id,
            eventType: 'PASS_VALIDATED',
            payload: {
              busPassId: busPass.id,
              passReference: busPass.passReference,
              tripId,
              inspectorId: inspectorUser.id,
              remainingRides: nextRemaining,
              usedAt: now.toISOString()
            },
            correlationId: actorContext.correlationId
          },
          { transaction }
        );

        return { busPass, usage };
      });

      return {
        valid: true,
        idempotentReplay: Boolean(outcome.idempotentReplay),
        usage: outcome.usage,
        busPass: await this.passes.findByIdWithDetails(outcome.busPass.id)
      };
    } catch (err) {
      if (expiredPassIdToPersist) {
        await BusPass.update({ status: PASS_STATUS.EXPIRED }, {
          where: { id: expiredPassIdToPersist, status: PASS_STATUS.ACTIVE, expiresAt: { [Op.lte]: new Date() } }
        });
      }
      if (err instanceof UniqueConstraintError && idempotencyKey) {
        throw new ApiError(409, 'Scan key already used', { code: 'IDEMPOTENCY_CONFLICT' });
      }
      throw err;
    }
  }

  async revokePass(actorUser, passId, reason, actorContext = {}) {
    const busPass = await this.passes.findByPk(passId);
    if (!busPass) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Bus pass not found', { code: 'PASS_NOT_FOUND' });
    }
    if (actorUser.role === USER_ROLES.OPERATOR) {
      const ops = await this.operators.findForUser(actorUser.id);
      if (!ops.some((op) => op.id === busPass.operatorId)) {
        throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Cannot revoke pass belonging to another operator', {
          code: 'OPERATOR_SCOPE_FORBIDDEN'
        });
      }
    }

    await busPass.update({ status: PASS_STATUS.REVOKED });
    await Notification.create({
      userId: busPass.userId,
      channel: 'IN_APP',
      eventType: 'PASS_REVOKED',
      title: 'Bus Pass Revoked',
      message: `Pass ${busPass.passReference} has been revoked. Reason: ${reason}`,
      metadata: { busPassId: busPass.id }
    });
    await this.auditLogs.record({
      actorUserId: actorUser.id,
      actorRole: actorUser.role,
      action: 'PASS_REVOKED',
      entityType: 'BusPass',
      entityId: busPass.id,
      afterState: { reason },
      correlationId: actorContext.correlationId
    });

    return busPass;
  }
}

export const passService = new PassService();
