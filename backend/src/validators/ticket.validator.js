import Joi from 'joi';

export const ticketIdParamSchema = {
  params: Joi.object({
    id: Joi.string().uuid().required()
  })
};

export const listMyTicketsSchema = {
  query: Joi.object({
    status: Joi.string()
      .valid('PENDING_GENERATION', 'ACTIVE', 'USED', 'EXPIRED', 'REVOKED')
      .allow('')
      .optional(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20)
  })
};

export const validateTicketSchema = {
  body: Joi.object({
    qrToken: Joi.string().trim().min(10).max(2048).optional(),
    ticketReference: Joi.string().trim().min(4).max(64).optional(),
    tripId: Joi.string().uuid().optional(),
    deviceInfo: Joi.string().trim().max(255).optional()
  }).or('qrToken', 'ticketReference')
};

export const reissueTicketSchema = {
  params: Joi.object({
    id: Joi.string().uuid().required()
  }),
  body: Joi.object({
    reason: Joi.string().trim().min(3).max(500).default('Device lost or security reissue requested')
  }).default({ reason: 'Device lost or security reissue requested' })
};
