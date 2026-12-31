import { Router } from 'express';
import * as paymentController from '../../controllers/payment.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { requestRefundSchema } from '../../validators/payment.validator.js';

const router = Router();

router.use(authenticate);
router.get('/me', paymentController.getMyRefunds);
router.post('/', validate(requestRefundSchema), paymentController.requestRefund);

export default router;
