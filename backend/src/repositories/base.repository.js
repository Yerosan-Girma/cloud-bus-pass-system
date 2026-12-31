/**
 * Base repository encapsulating shared Sequelize data-access patterns.
 */
export class BaseRepository {
  constructor(model) {
    this.model = model;
  }

  async findByPk(id, options = {}) {
    return this.model.findByPk(id, options);
  }

  async findAll(options = {}) {
    return this.model.findAll(options);
  }

  async create(payload, options = {}) {
    return this.model.create(payload, options);
  }
}
