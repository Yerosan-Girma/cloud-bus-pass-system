import { Router } from 'express';
import * as adminUserController from '../../controllers/adminUser.controller.js';
import * as operatorController from '../../controllers/operator.controller.js';
import * as paymentController from '../../controllers/payment.controller.js';
import * as adminDashboardController from '../../controllers/adminDashboard.controller.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { USER_ROLES } from '../../constants/index.js';
import {
  listUsersQuerySchema,
  createUserSchema,
  updateUserStatusSchema,
  updateUserRoleSchema,
  listAuditLogsQuerySchema
} from '../../validators/adminUser.validator.js';
import { listAdminRecordsQuerySchema } from '../../validators/adminRecords.validator.js';
import {
  createOperatorSchema,
  updateOperatorSchema,
  createStationSchema,
  updateStationSchema
} from '../../validators/operator.validator.js';
import { adminProcessRefundSchema } from '../../validators/payment.validator.js';

const router = Router();

router.use(authenticate, authorize(USER_ROLES.ADMIN));

router.get('/users', validate(listUsersQuerySchema), adminUserController.listUsers);
router.post('/users', validate(createUserSchema), adminUserController.createUser);
router.patch('/users/:id/status', validate(updateUserStatusSchema), adminUserController.updateUserStatus);
router.patch('/users/:id/role', validate(updateUserRoleSchema), adminUserController.updateUserRole);
router.get('/audit-logs', validate(listAuditLogsQuerySchema), adminUserController.listAuditLogs);

router.get('/operators', operatorController.listOperators);
router.post('/operators', validate(createOperatorSchema), operatorController.createOperator);
router.patch('/operators/:id', validate(updateOperatorSchema), operatorController.updateOperator);

router.post('/stations', validate(createStationSchema), operatorController.createStation);
router.patch('/stations/:id', validate(updateStationSchema), operatorController.updateStation);

router.get('/refunds', paymentController.adminListRefunds);
router.post('/refunds/:id/process', validate(adminProcessRefundSchema), paymentController.adminProcessRefund);

router.get('/dashboard', adminDashboardController.getDashboard);
router.get('/bookings', validate(listAdminRecordsQuerySchema), adminDashboardController.listBookings);
router.get('/tickets', validate(listAdminRecordsQuerySchema), adminDashboardController.listTickets);
router.get('/payments', validate(listAdminRecordsQuerySchema), adminDashboardController.listPayments);
router.get('/passes', validate(listAdminRecordsQuerySchema), adminDashboardController.listPasses);
router.post('/outbox/retry', adminDashboardController.retryOutbox);
router.post('/reports/export', adminDashboardController.exportReport);

export default router;
