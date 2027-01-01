import Joi from 'joi';

export const initiatePaymentSchema = {
  body: Joi.object({
    bookingId: Joi.string().uuid().optional(),
    busPassId: Joi.string().uuid().optional(),
    idempotencyKey: Joi.string().trim().min(8).max(128).required(),
    simulateOutcome: Joi.string().valid('PENDING', 'SUCCEEDED', 'FAILED', 'DELAYED').default('PENDING'),
    renewal: Joi.boolean().default(false)
  }).xor('bookingId', 'busPassId')
};

export const paymentIdParamSchema = {
  params: Joi.object({
    id: Joi.string().uuid().required()
  })
};

export const listMyPaymentsSchema = {
  query: Joi.object({
    status: Joi.string().valid('INITIATED', 'PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED').allow('').optional(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20)
  })
};

export const simulatePaymentWebhookSchema = {
  params: Joi.object({
    id: Joi.string().uuid().required()
  }),
  body: Joi.object({
    outcome: Joi.string().valid('SUCCEEDED', 'FAILED', 'PENDING').required(),
    eventId: Joi.string().trim().max(128).optional()
  })
};

export const requestRefundSchema = {
  body: Joi.object({
    bookingId: Joi.string().uuid().required(),
    reason: Joi.string().trim().min(5).max(500).required()
  })
};

export const adminProcessRefundSchema = {
  params: Joi.object({
    id: Joi.string().uuid().required()
  }),
  body: Joi.object({
    action: Joi.string().valid('APPROVE_AND_REFUND', 'REJECT').required(),
    note: Joi.string().trim().max(500).allow('').optional()
  })
};
