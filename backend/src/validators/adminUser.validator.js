import Joi from 'joi';
import { ROLE_LIST, ACCOUNT_STATUS } from '../constants/index.js';

export const listUsersQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    role: Joi.string().valid(...ROLE_LIST).optional(),
    status: Joi.string().valid(...Object.values(ACCOUNT_STATUS)).optional(),
    search: Joi.string().trim().max(100).optional()
  })
};

export const updateUserStatusSchema = {
  params: Joi.object({
    id: Joi.string().uuid().required()
  }),
  body: Joi.object({
    status: Joi.string().valid(...Object.values(ACCOUNT_STATUS)).required(),
    reason: Joi.string().trim().max(255).allow(null, '').optional()
  })
};

export const updateUserRoleSchema = {
  params: Joi.object({
    id: Joi.string().uuid().required()
  }),
  body: Joi.object({
    role: Joi.string().valid(...ROLE_LIST).required()
  })
};

export const listAuditLogsQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(25),
    entityType: Joi.string().trim().max(60).optional(),
    actorUserId: Joi.string().uuid().optional()
  })
};
