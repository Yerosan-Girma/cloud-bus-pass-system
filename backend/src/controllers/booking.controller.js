import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { bookingService } from '../services/booking/booking.service.js';

function buildActorContext(req) {
  return {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
    correlationId: req.correlationId,
    idempotencyKey: req.get('idempotency-key') || req.get('x-idempotency-key') || null
  };
}

export const createBooking = asyncHandler(async (req, res) => {
  const result = await bookingService.createBooking(req.user, req.body, buildActorContext(req));
  return new ApiResponse({
    statusCode: result.idempotentReplay ? HTTP_STATUS.OK : HTTP_STATUS.CREATED,
    message: result.idempotentReplay
      ? 'Booking returned idempotently'
      : 'Seats reserved and booking created',
    data: result
  }).send(res);
});

export const getMyBookings = asyncHandler(async (req, res) => {
  const result = await bookingService.getMyBookings(req.user.id, req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Bookings retrieved successfully',
    data: result.items,
    meta: result.meta
  }).send(res);
});

export const getBookingById = asyncHandler(async (req, res) => {
  const booking = await bookingService.getBookingById(req.user, req.params.id);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Booking retrieved successfully',
    data: { booking }
  }).send(res);
});

export const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.cancelBooking(
    req.user,
    req.params.id,
    req.body?.reason,
    buildActorContext(req)
  );
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Booking cancelled successfully',
    data: { booking }
  }).send(res);
});
