import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { ticketService } from '../services/ticket/ticket.service.js';
import { tripRepository } from '../repositories/trip.repository.js';

function buildActorContext(req) {
  return {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
    correlationId: req.correlationId
  };
}

export const getMyTickets = asyncHandler(async (req, res) => {
  const result = await ticketService.getMyTickets(req.user.id, req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Tickets retrieved successfully',
    data: result.items,
    meta: result.meta
  }).send(res);
});

export const getTicketById = asyncHandler(async (req, res) => {
  const data = await ticketService.getTicketById(req.user, req.params.id);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Ticket retrieved successfully',
    data
  }).send(res);
});

export const downloadTicket = asyncHandler(async (req, res) => {
  const data = await ticketService.getTicketDownloadUrl(req.user, req.params.id);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Ticket download info retrieved',
    data
  }).send(res);
});

export const streamTicketPdf = asyncHandler(async (req, res) => {
  const { buffer, filename } = await ticketService.renderTicketPdfDirect(req.user, req.params.id);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(HTTP_STATUS.OK).send(buffer);
});

export const validateTicket = asyncHandler(async (req, res) => {
  const result = await ticketService.validateTicket(req.user, req.body, buildActorContext(req));
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Ticket validated and marked as USED',
    data: result
  }).send(res);
});

export const reissueTicket = asyncHandler(async (req, res) => {
  const result = await ticketService.reissueTicket(
    req.user,
    req.params.id,
    req.body?.reason,
    buildActorContext(req)
  );
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Ticket reissued with a new validation token',
    data: result
  }).send(res);
});

export const listAssignedTrips = asyncHandler(async (req, res) => {
  const trips = await tripRepository.listByInspector(req.user.id);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Inspector assigned trips retrieved',
    data: trips
  }).send(res);
});

export const listValidationHistory = asyncHandler(async (req, res) => {
  const validations = await ticketService.listInspectorHistory(req.user, req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Inspector scan history retrieved',
    data: validations
  }).send(res);
});
