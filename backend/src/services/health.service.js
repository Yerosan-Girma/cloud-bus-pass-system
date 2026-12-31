import { env } from '../config/environment.js';
import { checkLocalStackStatus } from '../config/aws.js';
import { healthRepository } from '../repositories/health.repository.js';

export class HealthService {
  constructor({ repository = healthRepository, checkAws = checkLocalStackStatus } = {}) {
    this.repository = repository;
    this.checkAws = checkAws;
  }

  async getHealthStatus({ deep = false } = {}) {
    const [database, aws] = await Promise.all([
      this.repository.checkDatabase(),
      deep ? this.checkAws() : Promise.resolve({ status: 'skipped', endpoint: env.aws.endpointUrl })
    ]);

    const dependenciesHealthy =
      database.status === 'connected' &&
      (!deep || aws.status === 'connected');

    return {
      status: dependenciesHealthy ? 'ok' : 'degraded',
      service: 'cloud-bus-pass-backend',
      environment: env.nodeEnv,
      currency: env.defaultCurrency,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      checks: {
        database,
        aws
      }
    };
  }
}

export const healthService = new HealthService();
