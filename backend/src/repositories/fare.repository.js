import { BaseRepository } from './base.repository.js';
import { FareRule, FareVersion } from '../models/index.js';

export class FareRepository extends BaseRepository {
  constructor() {
    super(FareRule);
  }

  async findRuleWithActiveVersions(routeId) {
    return this.model.findAll({
      where: { routeId, isActive: true },
      include: [
        {
          model: FareVersion,
          as: 'versions',
          where: { effectiveTo: null },
          required: false
        }
      ]
    });
  }

  async findOrCreateRule({ operatorId, routeId, seatType = 'REGULAR', currency = 'ETB' }, { transaction }) {
    const existing = await this.model.findOne({
      where: { routeId, seatType },
      transaction
    });
    if (existing) {
      if (!existing.isActive) {
        await existing.update({ isActive: true }, { transaction });
      }
      return existing;
    }
    return this.model.create(
      { operatorId, routeId, seatType, currency, isActive: true },
      { transaction }
    );
  }

  async getLatestVersion(fareRuleId, { transaction = null } = {}) {
    return FareVersion.findOne({
      where: { fareRuleId },
      order: [['versionNumber', 'DESC']],
      transaction
    });
  }

  async getActiveVersionForRouteSeat(routeId, seatType = 'REGULAR', { transaction = null } = {}) {
    const rule = await this.model.findOne({
      where: { routeId, seatType, isActive: true },
      transaction
    });
    if (!rule) return null;
    return FareVersion.findOne({
      where: { fareRuleId: rule.id, effectiveTo: null },
      order: [['versionNumber', 'DESC']],
      transaction
    });
  }
}

export const fareRepository = new FareRepository();
