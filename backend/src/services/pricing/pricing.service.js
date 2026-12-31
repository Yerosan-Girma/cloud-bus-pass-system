import { sequelize, Route } from '../../models/index.js';
import { fareRepository } from '../../repositories/fare.repository.js';
import { auditLogRepository } from '../../repositories/auditLog.repository.js';
import { ApiError } from '../../utils/ApiError.js';
import { HTTP_STATUS, DEFAULT_CURRENCY } from '../../constants/index.js';

export class PricingService {
  constructor({ fares = fareRepository, auditLogs = auditLogRepository } = {}) {
    this.fares = fares;
    this.auditLogs = auditLogs;
  }

  /**
   * Authoritative server-side pricing calculation using PostgreSQL fare_versions.
   * Never trusts client-submitted prices.
   */
  async calculateTripFare({ routeId, tripSeats, transaction = null }) {
    if (!Array.isArray(tripSeats) || tripSeats.length === 0) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'At least one seat is required for pricing', {
        code: 'SEATS_REQUIRED'
      });
    }

    const versionCache = new Map();
    let baseAmountMinor = 0;
    let discountAmountMinor = 0;
    let serviceFeeAmountMinor = 0;
    let totalAmountMinor = 0;
    let primaryFareVersionId = null;
    let currency = DEFAULT_CURRENCY;
    const seatBreakdown = [];

    for (const seat of tripSeats) {
      const seatType = seat.seatType || 'REGULAR';
      let fareVersion = versionCache.get(seatType);

      if (!fareVersion) {
        fareVersion = await this.fares.getActiveVersionForRouteSeat(routeId, seatType, { transaction });
        if (!fareVersion && seatType !== 'REGULAR') {
          fareVersion = await this.fares.getActiveVersionForRouteSeat(routeId, 'REGULAR', { transaction });
        }
        if (!fareVersion) {
          throw new ApiError(
            HTTP_STATUS.UNPROCESSABLE_ENTITY,
            `No active fare rule configured for route ${routeId} (${seatType})`,
            { code: 'FARE_RULE_MISSING' }
          );
        }
        versionCache.set(seatType, fareVersion);
      }

      const unitBase = Number(fareVersion.baseFareMinor);
      const unitDiscount = Number(fareVersion.discountMinor);
      const unitFee = Number(fareVersion.serviceFeeMinor);
      const unitFinal = Number(fareVersion.finalFareMinor);

      if (unitFinal !== unitBase - unitDiscount + unitFee || unitFinal < 0) {
        throw new ApiError(HTTP_STATUS.INTERNAL_SERVER_ERROR, 'Invalid stored fare rule integrity', {
          code: 'FARE_INTEGRITY_ERROR'
        });
      }

      if (!primaryFareVersionId) {
        primaryFareVersionId = fareVersion.id;
        currency = fareVersion.currency;
      } else if (fareVersion.currency !== currency) {
        throw new ApiError(HTTP_STATUS.UNPROCESSABLE_ENTITY, 'Mixed fare currencies on same trip', {
          code: 'CURRENCY_MISMATCH'
        });
      }

      baseAmountMinor += unitBase;
      discountAmountMinor += unitDiscount;
      serviceFeeAmountMinor += unitFee;
      totalAmountMinor += unitFinal;

      seatBreakdown.push({
        tripSeatId: seat.id,
        seatNumber: seat.seatNumber,
        seatType,
        fareVersionId: fareVersion.id,
        versionNumber: fareVersion.versionNumber,
        unitBaseMinor: unitBase,
        unitDiscountMinor: unitDiscount,
        unitServiceFeeMinor: unitFee,
        unitFareMinor: unitFinal
      });
    }

    const fareSnapshot = {
      calculatedAt: new Date().toISOString(),
      routeId,
      currency,
      baseAmountMinor,
      discountAmountMinor,
      serviceFeeAmountMinor,
      totalAmountMinor,
      seats: seatBreakdown
    };

    return {
      fareVersionId: primaryFareVersionId,
      currency,
      baseAmountMinor,
      discountAmountMinor,
      serviceFeeAmountMinor,
      totalAmountMinor,
      seatBreakdown,
      fareSnapshot
    };
  }

  async listRouteFares(routeId) {
    return this.fares.findRuleWithActiveVersions(routeId);
  }

  async upsertFareVersion(
    {
      operatorId,
      routeId,
      seatType = 'REGULAR',
      baseFareMinor,
      discountMinor = 0,
      serviceFeeMinor = 0,
      currency = DEFAULT_CURRENCY
    },
    actorContext = {}
  ) {
    const base = Number(baseFareMinor);
    const discount = Number(discountMinor);
    const fee = Number(serviceFeeMinor);
    const finalFareMinor = base - discount + fee;

    if (base < 0 || discount < 0 || fee < 0 || finalFareMinor < 0) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Fare calculation resulted in a negative amount', {
        code: 'INVALID_FARE_AMOUNTS'
      });
    }

    const route = await Route.findByPk(routeId);
    if (!route) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Route not found', { code: 'ROUTE_NOT_FOUND' });
    }
    if (operatorId && route.operatorId !== operatorId) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Route does not belong to this operator', {
        code: 'OPERATOR_SCOPE_FORBIDDEN'
      });
    }

    return sequelize.transaction(async (transaction) => {
      const rule = await this.fares.findOrCreateRule(
        {
          operatorId: route.operatorId,
          routeId: route.id,
          seatType,
          currency
        },
        { transaction }
      );

      const latest = await this.fares.getLatestVersion(rule.id, { transaction });
      const now = new Date();
      if (latest && !latest.effectiveTo) {
        await latest.update({ effectiveTo: now }, { transaction });
      }

      const nextVersionNumber = latest ? latest.versionNumber + 1 : 1;
      const version = await rule.createVersion(
        {
          versionNumber: nextVersionNumber,
          baseFareMinor: base,
          discountMinor: discount,
          serviceFeeMinor: fee,
          finalFareMinor,
          currency,
          effectiveFrom: now,
          createdBy: actorContext.userId
        },
        { transaction }
      );

      await this.auditLogs.record(
        {
          actorUserId: actorContext.userId,
          actorRole: actorContext.role,
          action: 'FARE_VERSION_CREATED',
          entityType: 'FareVersion',
          entityId: version.id,
          beforeState: latest ? { versionNumber: latest.versionNumber, finalFareMinor: Number(latest.finalFareMinor) } : null,
          afterState: {
            routeId: route.id,
            seatType,
            versionNumber: nextVersionNumber,
            baseFareMinor: base,
            discountMinor: discount,
            serviceFeeMinor: fee,
            finalFareMinor,
            currency
          },
          ipAddress: actorContext.ipAddress,
          userAgent: actorContext.userAgent,
          correlationId: actorContext.correlationId
        },
        { transaction }
      );

      return { rule, version };
    });
  }
}

export const pricingService = new PricingService();
