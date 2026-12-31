import Joi from 'joi';

const emailRule = Joi.string().trim().email({ tlds: { allow: false } }).max(255);

const passwordRule = Joi.string()
  .min(8)
  .max(72)
  .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/)
  .messages({
    'string.pattern.base':
      'Password must include at least one uppercase letter, one lowercase letter, and one digit'
  });

export const registerSchema = {
  body: Joi.object({
    email: emailRule.required(),
    phone: Joi.string().trim().pattern(/^\+?[0-9]{7,15}$/).allow(null, '').optional(),
    fullName: Joi.string().trim().min(2).max(150).required(),
    password: passwordRule.required()
  })
};

export const loginSchema = {
  body: Joi.object({
    email: emailRule.required(),
    password: Joi.string().min(1).max(72).required()
  })
};

export const refreshSchema = {
  body: Joi.object({
    refreshToken: Joi.string().optional()
  })
};

export const logoutSchema = {
  body: Joi.object({
    refreshToken: Joi.string().optional(),
    allSessions: Joi.boolean().default(false)
  })
};

export const forgotPasswordSchema = {
  body: Joi.object({
    email: emailRule.required()
  })
};

export const resetPasswordSchema = {
  body: Joi.object({
    token: Joi.string().trim().min(16).max(256).required(),
    newPassword: passwordRule.required()
  })
};

export const updateProfileSchema = {
  body: Joi.object({
    fullName: Joi.string().trim().min(2).max(150).optional(),
    phone: Joi.string().trim().pattern(/^\+?[0-9]{7,15}$/).allow(null, '').optional(),
    currentPassword: Joi.string().max(72).optional(),
    newPassword: passwordRule.optional()
  }).min(1)
};
