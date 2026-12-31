import Joi from 'joi';

export const listPassPlansSchema = {
  query: Joi.object({
    planType: Joi.string().valid('DAILY', 'WEEKLY', 'MONTHLY', 'ROUTE_SPECIFIC', 'MULTI_RIDE').allow('').optional(),
    operatorId: Joi.string().uuid().allow('').optional()
  })
};

export const createPassPlanSchema = {
  body: Joi.object({
    operatorId: Joi.string().uuid().allow(null).optional(),
    routeId: Joi.string().uuid().allow(null).optional(),
    name: Joi.string().trim().min(3).max(150).required(),
    code: Joi.string().trim().min(3).max(50).optional(),
    planType: Joi.string().valid('DAILY', 'WEEKLY', 'MONTHLY', 'ROUTE_SPECIFIC', 'MULTI_RIDE').required(),
    priceMinor: Joi.number().integer().min(100).required(),
    currency: Joi.string().length(3).uppercase().default('ETB'),
    validityDays: Joi.number().integer().min(1).max(365).required(),
    maxRides: Joi.number().integer().min(1).max(500).allow(null).optional(),
    activationMode: Joi.string().valid('ON_PURCHASE', 'ON_FIRST_USE').default('ON_PURCHASE')
  })
};

export const purchasePassSchema = {
  body: Joi.object({
    planId: Joi.string().uuid().required(),
    idempotencyKey: Joi.string().trim().min(8).max(128).required(),
    simulateOutcome: Joi.string().valid('PENDING', 'SUCCEEDED', 'FAILED').default('SUCCEEDED')
  })
};

export const passIdParamSchema = {
  params: Joi.object({
    id: Joi.string().uuid().required()
  })
};

export const renewPassSchema = {
  params: Joi.object({
    id: Joi.string().uuid().required()
  }),
  body: Joi.object({
    idempotencyKey: Joi.string().trim().min(8).max(128).required(),
    simulateOutcome: Joi.string().valid('PENDING', 'SUCCEEDED', 'FAILED').default('SUCCEEDED')
  })
};

export const validatePassSchema = {
  body: Joi.object({
    qrToken: Joi.string().trim().min(10).max(2048).optional(),
    passReference: Joi.string().trim().min(4).max(64).optional(),
    tripId: Joi.string().uuid().optional(),
    idempotencyKey: Joi.string().trim().min(8).max(128).optional()
  }).or('qrToken', 'passReference')
};

export const revokePassSchema = {
  params: Joi.object({
    id: Joi.string().uuid().required()
  }),
  body: Joi.object({
    reason: Joi.string().trim().min(3).max(500).default('Pass revoked by administrator')
  })
};
