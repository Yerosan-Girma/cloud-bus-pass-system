import { Router } from 'express';
import Joi from 'joi';
import * as uploadController from '../../controllers/upload.controller.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { USER_ROLES } from '../../constants/index.js';

const router = Router();

router.use(authenticate, authorize(USER_ROLES.OPERATOR, USER_ROLES.ADMIN));

router.post(
  '/assets',
  validate({
    body: Joi.object({
      folder: Joi.string().valid('buses', 'operators').required(),
      entityId: Joi.string().uuid().required(),
      contentType: Joi.string().valid('image/jpeg', 'image/png', 'image/webp').required(),
      base64Data: Joi.string().min(16).required()
    })
  }),
  uploadController.uploadAsset
);

router.delete(
  '/assets',
  authorize(USER_ROLES.ADMIN),
  validate({
    body: Joi.object({
      key: Joi.string().trim().min(4).max(255).required()
    })
  }),
  uploadController.deleteAsset
);

export default router;
