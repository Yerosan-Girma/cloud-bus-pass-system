import { Router } from 'express';
import Joi from 'joi';
import * as notificationController from '../../controllers/notification.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';

const router = Router();

router.use(authenticate);

router.get('/me', notificationController.listMyNotifications);
router.post('/read-all', notificationController.markAllAsRead);
router.patch(
  '/:id/read',
  validate({ params: Joi.object({ id: Joi.string().uuid().required() }) }),
  notificationController.markAsRead
);

export default router;
