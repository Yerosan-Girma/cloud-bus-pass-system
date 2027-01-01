import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { adminUserService } from '../services/auth/index.js';

function buildActorContext(req) {
  return {
    userId: req.user.id,
    role: req.user.role,
    ipAddress: req.ip || req.socket?.remoteAddress || null,
    userAgent: req.headers['user-agent'] || null,
    correlationId: req.requestId || null
  };
}

export const listUsers = asyncHandler(async (req, res) => {
  const result = await adminUserService.listUsers(req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Users retrieved successfully',
    data: result.items,
    meta: result.meta
  }).send(res);
});

export const createUser = asyncHandler(async (req, res) => {
  const result = await adminUserService.createUser(req.body, buildActorContext(req));
  return new ApiResponse({
    statusCode: HTTP_STATUS.CREATED,
    message: 'User account created successfully',
    data: result
  }).send(res);
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await adminUserService.updateUserStatus(
    {
      targetUserId: req.params.id,
      status: req.body.status,
      reason: req.body.reason
    },
    buildActorContext(req)
  );
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'User account status updated successfully',
    data: { user }
  }).send(res);
});

export const updateUserRole = asyncHandler(async (req, res) => {
  const user = await adminUserService.updateUserRole(
    {
      targetUserId: req.params.id,
      role: req.body.role,
      operatorId: req.body.operatorId || null
    },
    buildActorContext(req)
  );
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'User role updated successfully',
    data: { user }
  }).send(res);
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const result = await adminUserService.listAuditLogs(req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Audit logs retrieved successfully',
    data: result.items,
    meta: result.meta
  }).send(res);
});
