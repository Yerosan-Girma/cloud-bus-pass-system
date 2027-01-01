import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { passService } from '../services/pass/pass.service.js';

function buildActorContext(req) {
  return {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
    correlationId: req.correlationId
  };
}

export const listPassPlans = asyncHandler(async (req, res) => {
  const plans = await passService.listPlans(req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Bus pass plans retrieved',
    data: plans
  }).send(res);
});

export const createPassPlan = asyncHandler(async (req, res) => {
  const plan = await passService.createPlan(req.user, req.body, buildActorContext(req));
  return new ApiResponse({
    statusCode: HTTP_STATUS.CREATED,
    message: 'Bus pass plan created',
    data: { plan }
  }).send(res);
});

export const purchasePass = asyncHandler(async (req, res) => {
  const result = await passService.purchasePass(req.user, req.body, buildActorContext(req));
  return new ApiResponse({
    statusCode: result.idempotentReplay ? HTTP_STATUS.OK : HTTP_STATUS.CREATED,
    message: 'Bus pass purchase initiated',
    data: result
  }).send(res);
});

export const getMyPasses = asyncHandler(async (req, res) => {
  const result = await passService.getMyPasses(req.user.id, req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Bus passes retrieved',
    data: result.items,
    meta: result.meta
  }).send(res);
});

export const getPassById = asyncHandler(async (req, res) => {
  const busPass = await passService.getPassById(req.user, req.params.id);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Bus pass retrieved',
    data: { busPass }
  }).send(res);
});

export const activatePass = asyncHandler(async (req, res) => {
  const busPass = await passService.activatePass(req.user, req.params.id, buildActorContext(req));
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Bus pass activated',
    data: { busPass }
  }).send(res);
});

export const renewPass = asyncHandler(async (req, res) => {
  const result = await passService.renewPass(req.user, req.params.id, req.body, buildActorContext(req));
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Bus pass renewal processed',
    data: result
  }).send(res);
});

export const validatePass = asyncHandler(async (req, res) => {
  const result = await passService.validatePass(req.user, req.body, buildActorContext(req));
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Bus pass validated successfully',
    data: result
  }).send(res);
});

export const revokePass = asyncHandler(async (req, res) => {
  const busPass = await passService.revokePass(
    req.user,
    req.params.id,
    req.body?.reason,
    buildActorContext(req)
  );
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Bus pass revoked',
    data: { busPass }
  }).send(res);
});
