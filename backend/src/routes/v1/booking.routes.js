import Joi from 'joi';
import { exchangeBooking } from '../../services/booking/changeBooking.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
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

router.post('/:id/exchange', validate({
  params: bookingIdParamSchema.params,
  body: Joi.object({
    tripId: Joi.string().uuid().required(),
    moves: Joi.array().items(Joi.object({
      from: Joi.string().uuid().required(), to: Joi.string().uuid().required()
    })).min(1).max(10).unique('from').unique('to').required()
  })
}), asyncHandler(async (req, res) => {
  res.json({ data: await exchangeBooking(req.user, req.params.id, req.body) });
}));

export default router;
