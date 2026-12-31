import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { tripService } from '../services/trip/trip.service.js';

export const searchTrips = asyncHandler(async (req, res) => {
  const result = await tripService.searchTrips(req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Trips retrieved successfully',
    data: result.items,
    meta: result.meta
  }).send(res);
});

export const getTripDetails = asyncHandler(async (req, res) => {
  const trip = await tripService.getTripDetails(req.params.id);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Trip details retrieved successfully',
    data: { trip }
  }).send(res);
});

export const getTripSeats = asyncHandler(async (req, res) => {
  const seatMap = await tripService.getTripSeats(req.params.id);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Trip seat layout retrieved successfully',
    data: seatMap
  }).send(res);
});

export const getPopularRoutes = asyncHandler(async (_req, res) => {
  const routes = await tripService.getPopularRoutes();
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Popular routes retrieved successfully',
    data: routes
  }).send(res);
});

export const listStations = asyncHandler(async (req, res) => {
  const stations = await tripService.listStations(req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Stations retrieved successfully',
    data: stations
  }).send(res);
});
