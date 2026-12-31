import { ApiError } from '../utils/ApiError.js';
import { HTTP_STATUS } from '../constants/index.js';

/**
 * Joi middleware validating request segments (`body`, `query`, `params`).
 */
export function validate(schemas = {}) {
  return (req, _res, next) => {
    const errors = [];

    for (const segment of ['params', 'query', 'body']) {
      if (!schemas[segment]) continue;
      const { error, value } = schemas[segment].validate(req[segment], {
        abortEarly: false,
        stripUnknown: true
      });
      if (error) {
        errors.push(
          ...error.details.map((d) => ({
            location: segment,
            field: d.path.join('.'),
            message: d.message
          }))
        );
      } else {
        req[segment] = value;
      }
    }

    if (errors.length > 0) {
      return next(
        new ApiError(HTTP_STATUS.BAD_REQUEST, 'Validation failed', {
          code: 'VALIDATION_ERROR',
          errors
        })
      );
    }

    return next();
  };
}
