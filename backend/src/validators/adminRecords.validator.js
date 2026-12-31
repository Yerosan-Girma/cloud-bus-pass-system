import Joi from 'joi';

export const listAdminRecordsQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    status: Joi.string().trim().max(40).allow('', null),
    provider: Joi.string().trim().max(40).allow('', null),
    search: Joi.string().trim().max(100).allow('', null)
  })
};
