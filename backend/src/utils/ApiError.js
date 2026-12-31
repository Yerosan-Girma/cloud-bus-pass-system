export class ApiError extends Error {
  constructor(statusCode = 500, message = 'Internal server error', options = {}) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = options.code || 'INTERNAL_ERROR';
    this.errors = options.errors || null;
    this.isOperational = options.isOperational ?? true;
    Error.captureStackTrace(this, this.constructor);
  }
}
