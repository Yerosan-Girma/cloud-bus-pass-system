import { waitForUpdate } from '../../events/liveUpdates.js';
import { Router } from 'express';
import * as tripController from '../../controllers/trip.controller.js';
import { validate } from '../../middleware/validate.js';
import {
  searchTripsSchema,
  tripIdParamSchema,
  listStationsQuerySchema
} from '../../validators/trip.validator.js';

const router = Router();

router.get('/popular-routes', tripController.getPopularRoutes);
router.get('/stations', validate(listStationsQuerySchema), tripController.listStations);
router.get('/', validate(searchTripsSchema), tripController.searchTrips);
router.get('/:id', validate(tripIdParamSchema), tripController.getTripDetails);
router.get('/:id/seats', validate(tripIdParamSchema), tripController.getTripSeats);

router.get('/:id/changes', validate(tripIdParamSchema), (req, res) => waitForUpdate('seats:' + req.params.id, res));
export default router;
