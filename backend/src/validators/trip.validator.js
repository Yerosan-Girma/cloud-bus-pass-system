import Joi from 'joi';

export const searchTripsSchema = {
  query: Joi.object({
    routeId: Joi.string().uuid().optional(),
    origin: Joi.string().trim().max(100).allow('').optional(),
    destination: Joi.string().trim().max(100).allow('').optional(),
    travelDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('').optional(),
    operatorId: Joi.string().uuid().allow('').optional(),
    minSeats: Joi.number().integer().min(1).max(20).default(1),
    minPriceMinor: Joi.number().integer().min(0).optional(),
    maxPriceMinor: Joi.number().integer().min(0).optional(),
    departurePeriod: Joi.string().valid('MORNING', 'AFTERNOON', 'EVENING').allow('').optional(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20)
  })
};

export const tripIdParamSchema = {
  params: Joi.object({
    id: Joi.string().uuid().required()
  })
};

export const listStationsQuerySchema = {
  query: Joi.object({
    search: Joi.string().trim().max(100).allow('').optional(),
    city: Joi.string().trim().max(100).allow('').optional()
  })
};
