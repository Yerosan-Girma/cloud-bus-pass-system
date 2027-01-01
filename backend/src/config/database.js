import { Sequelize } from 'sequelize';
import { env } from './environment.js';
import { logger } from './logger.js';

const commonOptions = {
  dialect: 'postgres',
  ...(env.isProduction ? { dialectOptions: { ssl: { require: true, rejectUnauthorized: env.pgSslRejectUnauthorized } } } : {}),
  logging: (sql) => logger.debug(sql),
  pool: {
    max: env.db.poolMax,
    min: 0,
    acquire: 30000,
    idle: 10000
  }
};

export const sequelize = env.db.host
  ? new Sequelize(env.db.name, env.db.user, env.db.password, {
      ...commonOptions,
      host: env.db.host,
      port: env.db.port
    })
  : new Sequelize(env.databaseUrl, commonOptions);

export async function checkDatabaseConnection() {
  try {
    await sequelize.authenticate();
    return { status: 'connected' };
  } catch (error) {
    return {
      status: 'disconnected',
      error: error.message
    };
  }
}
