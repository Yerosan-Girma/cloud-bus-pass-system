import { checkDatabaseConnection } from '../config/database.js';
import { sequelize, SystemMeta } from '../models/index.js';

export class HealthRepository {
  async checkDatabase() {
    const base = await checkDatabaseConnection();
    if (base.status !== 'connected') {
      return base;
    }

    try {
      const [rows] = await sequelize.query('SELECT NOW() AS server_time');
      let schemaVersion = null;
      try {
        const meta = await SystemMeta.findByPk('schema_phase');
        schemaVersion = meta?.value || null;
      } catch {
        schemaVersion = 'pending_migration';
      }
      return {
        status: 'connected',
        serverTime: rows?.[0]?.server_time || null,
        schemaPhase: schemaVersion
      };
    } catch (error) {
      return {
        status: 'connected',
        warning: error.message
      };
    }
  }
}

export const healthRepository = new HealthRepository();
