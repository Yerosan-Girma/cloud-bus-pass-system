import { Router } from 'express';
import * as authController from '../../controllers/auth.controller.js';
import { validate } from '../../middleware/validate.js';
import { authenticate, optionalAuthenticate } from '../../middleware/auth.js';
import { verifyCsrfForCookieAuth } from '../../middleware/csrf.js';
import { loginRateLimiter, authActionRateLimiter } from '../../middleware/rateLimiter.js';
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  logoutSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  updateProfileSchema
} from '../../validators/auth.validator.js';

const router = Router();

router.post('/register', authActionRateLimiter, validate(registerSchema), authController.register);
router.post('/login', loginRateLimiter, validate(loginSchema), authController.login);
router.post('/refresh', authActionRateLimiter, verifyCsrfForCookieAuth, validate(refreshSchema), authController.refresh);
router.post('/logout', optionalAuthenticate, verifyCsrfForCookieAuth, validate(logoutSchema), authController.logout);
router.post('/forgot-password', authActionRateLimiter, validate(forgotPasswordSchema), authController.forgotPassword);
router.post('/reset-password', authActionRateLimiter, validate(resetPasswordSchema), authController.resetPassword);

router.get('/me', authenticate, authController.getMe);
router.patch('/me', authenticate, validate(updateProfileSchema), authController.updateMe);

export default router;
