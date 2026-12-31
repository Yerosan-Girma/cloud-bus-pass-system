import { BaseRepository } from './base.repository.js';
import { Bus, BusSeat } from '../models/index.js';

export class BusRepository extends BaseRepository {
  constructor() {
    super(Bus);
  }

  async findByIdWithSeats(id, options = {}) {
    return this.model.findByPk(id, {
      include: [
        {
          model: BusSeat,
          as: 'seats',
          order: [
            ['rowIndex', 'ASC'],
            ['columnIndex', 'ASC']
          ]
        }
      ],
      ...options
    });
  }

  async findByPlate(plateNumber) {
    return this.model.findOne({ where: { plateNumber: String(plateNumber).trim().toUpperCase() } });
  }

  async listByOperator(operatorIds, { status = null } = {}) {
    const where = { operatorId: operatorIds };
    if (status) where.status = status;
    return this.model.findAll({
      where,
      include: [{ model: BusSeat, as: 'seats' }],
      order: [['createdAt', 'DESC']]
    });
  }

  async createWithSeats(busData, seatsData, { transaction }) {
    const bus = await this.model.create(busData, { transaction });
    if (seatsData.length > 0) {
      await BusSeat.bulkCreate(
        seatsData.map((s) => ({ ...s, busId: bus.id })),
        { transaction }
      );
    }
    return this.findByIdWithSeats(bus.id, { transaction });
  }

  async replaceSeats(busId, seatsData, { transaction }) {
    await BusSeat.destroy({ where: { busId }, transaction });
    const created = await BusSeat.bulkCreate(
      seatsData.map((s) => ({ ...s, busId })),
      { transaction }
    );
    await this.model.update(
      { totalSeats: seatsData.filter((s) => s.isActive !== false).length },
      { where: { id: busId }, transaction }
    );
    return created;
  }
}

export const busRepository = new BusRepository();
