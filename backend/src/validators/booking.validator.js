import Joi from 'joi';

export const createBookingSchema = {
  body: Joi.object({
    tripId: Joi.string().uuid().required(),
    seatIds: Joi.array().items(Joi.string().uuid()).min(1).max(10).required(),
    travelers: Joi.array().items(Joi.object({
      seatId: Joi.string().uuid().required(),
      name: Joi.string().trim().min(2).max(150).required(),
      phone: Joi.string().trim().min(7).max(32).required()
    })).min(1).max(10).unique('seatId'),
    passengerName: Joi.string().trim().min(2).max(150).required(),
    passengerPhone: Joi.string().trim().min(7).max(32).required(),
    passengerEmail: Joi.string().email({ tlds: { allow: false } }).max(255).required(),
    idempotencyKey: Joi.string().trim().min(8).max(128).optional()
  })
};

export const bookingIdParamSchema = {
  params: Joi.object({
    id: Joi.string().uuid().required()
  })
};

export const listMyBookingsSchema = {
  query: Joi.object({
    status: Joi.string()
      .valid('PENDING_PAYMENT', 'CONFIRMED', 'EXPIRED', 'CANCELLED', 'REFUND_PENDING', 'REFUNDED')
      .allow('')
      .optional(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20)
  })
};

export const cancelBookingSchema = {
  params: Joi.object({
    id: Joi.string().uuid().required()
  }),
  body: Joi.object({
    reason: Joi.string().trim().min(3).max(500).default('Passenger requested cancellation')
  }).default({ reason: 'Passenger requested cancellation' })
};
