import { Router } from 'express';
import * as paymentController from '../../controllers/payment.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  initiatePaymentSchema,
  paymentIdParamSchema,
  listMyPaymentsSchema,
  simulatePaymentWebhookSchema
} from '../../validators/payment.validator.js';

const router = Router();

router.post('/webhook', paymentController.handleWebhook);

router.use(authenticate);
router.post('/initiate', validate(initiatePaymentSchema), paymentController.initiatePayment);
router.get('/me', validate(listMyPaymentsSchema), paymentController.getMyPayments);
router.post('/:id/simulate', validate(simulatePaymentWebhookSchema), paymentController.simulateMockWebhook);
router.get('/:id', validate(paymentIdParamSchema), paymentController.getPaymentById);

export default router;
