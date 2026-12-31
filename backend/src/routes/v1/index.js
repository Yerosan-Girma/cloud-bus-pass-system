import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import adminRoutes from './admin.routes.js';
import tripRoutes from './trip.routes.js';
import operatorRoutes from './operator.routes.js';
import bookingRoutes from './booking.routes.js';
import paymentRoutes from './payment.routes.js';
import refundRoutes from './refund.routes.js';
import ticketRoutes from './ticket.routes.js';
import passRoutes from './pass.routes.js';
import inspectorRoutes from './inspector.routes.js';
import notificationRoutes from './notification.routes.js';
import uploadRoutes from './upload.routes.js';
import docsRoutes from './docs.routes.js';
import * as tripController from '../../controllers/trip.controller.js';
import { validate } from '../../middleware/validate.js';
import { listStationsQuerySchema } from '../../validators/trip.validator.js';

import supportRoutes from './support.routes.js';

const router = Router();
router.use(supportRoutes);

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/admin', adminRoutes);
router.use('/trips', tripRoutes);
router.use('/operator', operatorRoutes);
router.use('/bookings', bookingRoutes);
router.use('/payments', paymentRoutes);
router.use('/refunds', refundRoutes);
router.use('/tickets', ticketRoutes);
router.use('/passes', passRoutes);
router.use('/inspector', inspectorRoutes);
router.use('/notifications', notificationRoutes);
router.use('/uploads', uploadRoutes);
router.use('/', docsRoutes);
router.get('/stations', validate(listStationsQuerySchema), tripController.listStations);

export default router;
