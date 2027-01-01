import { logger } from '../config/logger.js';
import { generateId } from '../utils/generateId.js';

export function requestLogger(req, res, next) {
  const start = Date.now();
  const requestId = req.headers['x-request-id'] || generateId('req');
  req.requestId = requestId;
  req.correlationId = requestId;
  res.setHeader('x-request-id', requestId);

  res.on('finish', () => {
    logger.info('HTTP request completed', {
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - start
    });
  });

  next();
}
