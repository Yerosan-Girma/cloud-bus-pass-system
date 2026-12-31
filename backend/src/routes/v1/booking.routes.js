import { Router } from 'express';
import * as bookingController from '../../controllers/booking.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  createBookingSchema,
  bookingIdParamSchema,
  listMyBookingsSchema,
  cancelBookingSchema
} from '../../validators/booking.validator.js';

const router = Router();

router.use(authenticate);

router.post('/', validate(createBookingSchema), bookingController.createBooking);
router.get('/me', validate(listMyBookingsSchema), bookingController.getMyBookings);
router.get('/:id', validate(bookingIdParamSchema), bookingController.getBookingById);
router.post('/:id/cancel', validate(cancelBookingSchema), bookingController.cancelBooking);

export default router;
