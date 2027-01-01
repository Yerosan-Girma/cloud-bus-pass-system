import { Router } from 'express';
import * as passController from '../../controllers/pass.controller.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { USER_ROLES } from '../../constants/index.js';
import {
  listPassPlansSchema,
  createPassPlanSchema,
  purchasePassSchema,
  passIdParamSchema,
  renewPassSchema,
  validatePassSchema,
  revokePassSchema
} from '../../validators/pass.validator.js';

const router = Router();

router.get('/plans', validate(listPassPlansSchema), passController.listPassPlans);

router.use(authenticate);
router.post(
  '/plans',
  authorize(USER_ROLES.ADMIN, USER_ROLES.OPERATOR),
  validate(createPassPlanSchema),
  passController.createPassPlan
);
router.post('/purchase', validate(purchasePassSchema), passController.purchasePass);
router.get('/me', passController.getMyPasses);
router.get('/:id', validate(passIdParamSchema), passController.getPassById);
router.post('/:id/activate', validate(passIdParamSchema), passController.activatePass);
router.post('/:id/renew', validate(renewPassSchema), passController.renewPass);
router.post(
  '/validate',
  authorize(USER_ROLES.INSPECTOR, USER_ROLES.OPERATOR, USER_ROLES.ADMIN),
  validate(validatePassSchema),
  passController.validatePass
);
router.post(
  '/:id/revoke',
  authorize(USER_ROLES.ADMIN, USER_ROLES.OPERATOR),
  validate(revokePassSchema),
  passController.revokePass
);

export default router;
