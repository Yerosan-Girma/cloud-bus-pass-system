import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { adminDashboardService } from '../services/admin/adminDashboard.service.js';

export const getDashboard = asyncHandler(async (_req, res) => {
  const data = await adminDashboardService.getDashboardMetrics();
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Admin dashboard metrics retrieved',
    data
  }).send(res);
});

export const listBookings = asyncHandler(async (req, res) => {
  const result = await adminDashboardService.listBookings(req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Admin bookings retrieved',
    data: result.items,
    meta: result.meta
  }).send(res);
});

export const listTickets = asyncHandler(async (req, res) => {
  const result = await adminDashboardService.listTickets(req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Admin tickets retrieved',
    data: result.items,
    meta: result.meta
  }).send(res);
});

export const listPayments = asyncHandler(async (req, res) => {
  const result = await adminDashboardService.listPayments(req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Admin payments retrieved',
    data: result.items,
    meta: result.meta
  }).send(res);
});

export const listPasses = asyncHandler(async (req, res) => {
  const result = await adminDashboardService.listPasses(req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Admin issued passes retrieved',
    data: result.items,
    meta: result.meta
  }).send(res);
});

export const retryOutbox = asyncHandler(async (_req, res) => {
  const data = await adminDashboardService.retryFailedOutbox();
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Failed outbox events queued for retry',
    data
  }).send(res);
});

export const exportReport = asyncHandler(async (req, res) => {
  const format = req.query.format === 'csv' ? 'csv' : 'json';
  const data = await adminDashboardService.exportSummaryReport(req.user, format);
  return new ApiResponse({
    statusCode: HTTP_STATUS.CREATED,
    message: 'Report exported to private S3 bucket',
    data
  }).send(res);
});
