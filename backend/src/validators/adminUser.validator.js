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

export const createUserSchema = {
  body: Joi.object({
    email: Joi.string().trim().email({ tlds: { allow: false } }).max(255).required(),
    fullName: Joi.string().trim().min(2).max(150).required(),
    phone: Joi.string().trim().pattern(/^\+?[0-9]{7,15}$/).allow(null, '').optional(),
    role: Joi.string().valid(...ROLE_LIST).required(),
    password: Joi.string().min(8).max(72).allow(null, '').optional(),
    operatorId: Joi.string().uuid().allow(null, '').optional(),
    operatorName: Joi.string().trim().min(2).max(160).allow(null, '').optional(),
    operatorCode: Joi.string().trim().min(2).max(40).allow(null, '').optional(),
    operatorLicense: Joi.string().trim().min(3).max(80).allow(null, '').optional()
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
    role: Joi.string().valid(...ROLE_LIST).required(),
    operatorId: Joi.string().uuid().allow(null, '').optional()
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
