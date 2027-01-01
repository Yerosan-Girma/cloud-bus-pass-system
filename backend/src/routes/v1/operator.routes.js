import { Router } from 'express';
import * as operatorController from '../../controllers/operator.controller.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { USER_ROLES } from '../../constants/index.js';
import {
  assignStaffSchema,
  createBusSchema,
  updateBusSchema,
  configureBusSeatsSchema,
  createRouteSchema,
  updateRouteSchema,
  scheduleTripSchema,
  updateTripSchema,
  cancelTripSchema,
  upsertFareSchema,
  createStationSchema
} from '../../validators/operator.validator.js';

const router = Router();

router.use(authenticate);

// Manifest can be viewed by ADMIN, OPERATOR, or assigned INSPECTOR
router.get(
  '/trips/:tripId/manifest',
  authorize(USER_ROLES.OPERATOR, USER_ROLES.INSPECTOR, USER_ROLES.ADMIN),
  operatorController.getManifest
);

// Remaining operator management endpoints require OPERATOR or ADMIN
router.use(authorize(USER_ROLES.OPERATOR, USER_ROLES.ADMIN));

router.get('/trips/:tripId/bookings', validate({ params: updateTripSchema.params }), operatorController.getTripBookings);
router.get('/me', operatorController.getMyOperators);
router.get('/staff', operatorController.listStaff);
router.post('/staff', validate(assignStaffSchema), operatorController.assignStaff);

router.post('/stations', validate(createStationSchema), operatorController.createStation);

router.get('/buses', operatorController.listBuses);
router.post('/buses', validate(createBusSchema), operatorController.createBus);
router.patch('/buses/:busId', validate(updateBusSchema), operatorController.updateBus);
router.put('/buses/:busId/seats', validate(configureBusSeatsSchema), operatorController.configureBusSeats);

router.get('/routes', operatorController.listRoutes);
router.post('/routes', validate(createRouteSchema), operatorController.createRoute);
router.patch('/routes/:routeId', validate(updateRouteSchema), operatorController.updateRoute);

router.get('/trips', operatorController.listTrips);
router.post('/trips', validate(scheduleTripSchema), operatorController.scheduleTrip);
router.patch('/trips/:tripId', validate(updateTripSchema), operatorController.updateTrip);
router.post('/trips/:tripId/cancel', validate(cancelTripSchema), operatorController.cancelTrip);

router.get('/fares/:routeId', operatorController.getRouteFares);
router.post('/fares', validate(upsertFareSchema), operatorController.upsertFare);

router.get('/reports/revenue', operatorController.getRevenueReport);

export default router;
