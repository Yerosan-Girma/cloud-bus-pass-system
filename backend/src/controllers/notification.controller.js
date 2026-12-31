import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { notificationService } from '../services/notification/notification.service.js';

export const listMyNotifications = asyncHandler(async (req, res) => {
  const result = await notificationService.listForUser(req.user.id, req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Notifications retrieved',
    data: result.items,
    meta: result.meta
  }).send(res);
});

export const markAsRead = asyncHandler(async (req, res) => {
  const notification = await notificationService.markAsRead(req.user.id, req.params.id);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Notification marked as read',
    data: { notification }
  }).send(res);
});

export const markAllAsRead = asyncHandler(async (req, res) => {
  const result = await notificationService.markAllAsRead(req.user.id);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'All notifications marked as read',
    data: result
  }).send(res);
});
