import { Op } from 'sequelize';
import { BaseRepository } from './base.repository.js';
import { Station } from '../models/index.js';

export class StationRepository extends BaseRepository {
  constructor() {
    super(Station);
  }

  async findByCode(code) {
    return this.model.findOne({ where: { code: String(code).trim().toUpperCase() } });
  }

  async listActive({ search = null, city = null } = {}) {
    const where = { isActive: true };
    if (city) where.city = { [Op.iLike]: `%${city}%` };
    if (search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { city: { [Op.iLike]: `%${search}%` } },
        { code: { [Op.iLike]: `%${search}%` } }
      ];
    }
    return this.model.findAll({ where, order: [['city', 'ASC'], ['name', 'ASC']] });
  }

  async listAll({ includeInactive = true } = {}) {
    const where = includeInactive ? {} : { isActive: true };
    return this.model.findAll({ where, order: [['city', 'ASC'], ['name', 'ASC']] });
  }
}

export const stationRepository = new StationRepository();
