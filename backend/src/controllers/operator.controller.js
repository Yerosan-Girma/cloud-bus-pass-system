import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { operatorService } from '../services/operator/operator.service.js';
import { pricingService } from '../services/pricing/pricing.service.js';

function actorCtx(req) {
  return {
    userId: req.user.id,
    role: req.user.role,
    ipAddress: req.ip || null,
    userAgent: req.headers['user-agent'] || null,
    correlationId: req.requestId || null
  };
}

export const getMyOperators = asyncHandler(async (req, res) => {
  const operators = await operatorService.getMyOperators(req.user);
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, data: operators }).send(res);
});

export const listOperators = asyncHandler(async (req, res) => {
  const result = await operatorService.listOperators(req.query);
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, data: result.items, meta: result.meta }).send(res);
});

export const createOperator = asyncHandler(async (req, res) => {
  const operator = await operatorService.createOperator(req.body, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.CREATED, message: 'Operator created', data: { operator } }).send(res);
});

export const updateOperator = asyncHandler(async (req, res) => {
  const operator = await operatorService.updateOperator(req.params.id, req.body, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, message: 'Operator updated', data: { operator } }).send(res);
});

export const listStaff = asyncHandler(async (req, res) => {
  const staff = await operatorService.listStaff(req.user, req.query.operatorId);
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, data: staff }).send(res);
});

export const assignStaff = asyncHandler(async (req, res) => {
  const staff = await operatorService.assignStaff(req.user, req.body, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.CREATED, message: 'Staff assigned', data: { staff } }).send(res);
});

export const createStation = asyncHandler(async (req, res) => {
  const station = await operatorService.createStation(req.body, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.CREATED, message: 'Station created', data: { station } }).send(res);
});

export const updateStation = asyncHandler(async (req, res) => {
  const station = await operatorService.updateStation(req.params.id, req.body, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, message: 'Station updated', data: { station } }).send(res);
});

export const listBuses = asyncHandler(async (req, res) => {
  const buses = await operatorService.listBuses(req.user, req.query.operatorId);
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, data: buses }).send(res);
});

export const createBus = asyncHandler(async (req, res) => {
  const bus = await operatorService.createBus(req.user, req.body, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.CREATED, message: 'Bus registered', data: { bus } }).send(res);
});

export const updateBus = asyncHandler(async (req, res) => {
  const bus = await operatorService.updateBus(req.user, req.params.busId, req.body, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, message: 'Bus updated', data: { bus } }).send(res);
});

export const configureBusSeats = asyncHandler(async (req, res) => {
  const bus = await operatorService.configureBusSeats(req.user, req.params.busId, req.body.seats, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, message: 'Bus seats updated', data: { bus } }).send(res);
});

export const listRoutes = asyncHandler(async (req, res) => {
  const routes = await operatorService.listRoutes(req.user, req.query.operatorId);
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, data: routes }).send(res);
});

export const createRoute = asyncHandler(async (req, res) => {
  const route = await operatorService.createRoute(req.user, req.body, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.CREATED, message: 'Route created', data: { route } }).send(res);
});

export const updateRoute = asyncHandler(async (req, res) => {
  const route = await operatorService.updateRoute(req.user, req.params.routeId, req.body, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, message: 'Route updated', data: { route } }).send(res);
});

export const listTrips = asyncHandler(async (req, res) => {
  const trips = await operatorService.listOperatorTrips(req.user, req.query);
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, data: trips }).send(res);
});

export const scheduleTrip = asyncHandler(async (req, res) => {
  const trip = await operatorService.scheduleTrip(req.user, req.body, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.CREATED, message: 'Trip scheduled', data: { trip } }).send(res);
});

export const updateTrip = asyncHandler(async (req, res) => {
  const trip = await operatorService.updateTrip(req.user, req.params.tripId, req.body, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, message: 'Trip updated', data: { trip } }).send(res);
});

export const cancelTrip = asyncHandler(async (req, res) => {
  const trip = await operatorService.cancelTrip(req.user, req.params.tripId, req.body.reason, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, message: 'Trip cancelled', data: { trip } }).send(res);
});

export const getTripBookings = asyncHandler(async (req, res) => {
  const bookings = await operatorService.getTripBookings(req.user, req.params.tripId);
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, data: bookings }).send(res);
});

export const getManifest = asyncHandler(async (req, res) => {
  const manifest = await operatorService.getPassengerManifest(req.user, req.params.tripId);
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, data: manifest }).send(res);
});

export const getRouteFares = asyncHandler(async (req, res) => {
  const fares = await pricingService.listRouteFares(req.params.routeId);
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, data: fares }).send(res);
});

export const upsertFare = asyncHandler(async (req, res) => {
  const operatorId = await operatorService.resolvePrimaryOperatorId(req.user, req.body.operatorId);
  const result = await pricingService.upsertFareVersion({ ...req.body, operatorId }, actorCtx(req));
  return new ApiResponse({ statusCode: HTTP_STATUS.CREATED, message: 'Fare version created', data: result }).send(res);
});

export const getRevenueReport = asyncHandler(async (req, res) => {
  const report = await operatorService.getRevenueReport(req.user, req.query.operatorId);
  return new ApiResponse({ statusCode: HTTP_STATUS.OK, data: report }).send(res);
});
