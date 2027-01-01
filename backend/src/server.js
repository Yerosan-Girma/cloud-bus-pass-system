import app from './app.js';
import { env } from './config/environment.js';
import { logger } from './config/logger.js';
import { sequelize } from './config/database.js';

import { startLiveUpdates } from './events/liveUpdates.js';
const stopLiveUpdates = startLiveUpdates();
const server = app.listen(env.port, () => {
  logger.info('Backend server listening', {
    port: env.port,
    environment: env.nodeEnv,
    awsEndpoint: env.aws.endpointUrl
  });
});

// Prevent premature TCP connection resets behind AWS ALB (60s default idle timeout)
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

async function shutdown(signal) {
  logger.info(`Received ${signal}; shutting down gracefully...`);
  server.close(async () => {
    try {
      await stopLiveUpdates();
      await sequelize.close();
      logger.info('Database pool closed.');
      process.exit(0);
    } catch (error) {
      logger.error('Error closing database pool', { error: error.message });
      process.exit(1);
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
