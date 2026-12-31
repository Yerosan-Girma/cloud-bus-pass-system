import { logger } from '../config/logger.js';
import { env } from '../config/environment.js';
import { ApiError } from '../utils/ApiError.js';
import { HTTP_STATUS } from '../constants/index.js';

export function notFoundHandler(req, _res, next) {
  next(
    new ApiError(HTTP_STATUS.NOT_FOUND, `Route ${req.method} ${req.originalUrl} not found`, {
      code: 'ROUTE_NOT_FOUND'
    })
  );
}

export function errorHandler(err, req, res, _next) {
  let error = err;

  if (err?.isJoi) {
    error = new ApiError(HTTP_STATUS.BAD_REQUEST, 'Validation error', {
      code: 'VALIDATION_ERROR',
      errors: err.details.map((d) => ({ field: d.path.join('.'), message: d.message }))
    });
  } else if (!(err instanceof ApiError)) {
    const statusCode = err?.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
    const message =
      statusCode === HTTP_STATUS.INTERNAL_SERVER_ERROR && env.isProduction
        ? 'Internal server error'
        : err?.message || 'Internal server error';
    error = new ApiError(statusCode, message, {
      code: err?.code || 'INTERNAL_ERROR',
      isOperational: false
    });
  }

  logger.error(error.message, {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
    statusCode: error.statusCode,
    code: error.code
  });

  const payload = {
    success: false,
    code: error.code,
    message: error.message,
    requestId: req.requestId || null,
    timestamp: new Date().toISOString()
  };

  if (error.errors) {
    payload.errors = error.errors;
  }

  if (!env.isProduction && !error.isOperational && err?.stack) {
    payload.stack = err.stack;
  }

  return res.status(error.statusCode).json(payload);
}
