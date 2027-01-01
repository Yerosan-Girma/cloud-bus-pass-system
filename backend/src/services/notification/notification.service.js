import { Notification, User } from '../../models/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { HTTP_STATUS } from '../../constants/index.js';
import { logger } from '../../config/logger.js';
import { sendEmail, emailEnabled } from '../../integrations/aws/email.js';
import { dynamodbService } from '../../integrations/aws/dynamodb.service.js';

export class NotificationService {
  async listForUser(userId, { unreadOnly = false, page = 1, limit = 25 } = {}) {
    const where = { userId };
    if (unreadOnly === true || unreadOnly === 'true') {
      where.isRead = false;
    }

    const offset = (Number(page) - 1) * Number(limit);
    const { rows, count } = await Notification.findAndCountAll({
      where,
      limit: Number(limit),
      offset,
      order: [['createdAt', 'DESC']]
    });

    const unreadCount = await Notification.count({ where: { userId, isRead: false } });

    return {
      items: rows,
      meta: {
        total: count,
        unreadCount,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(count / Number(limit)) || 1
      }
    };
  }

  async markAsRead(userId, notificationId) {
    const notification = await Notification.findByPk(notificationId);
    if (!notification) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Notification not found', {
        code: 'NOTIFICATION_NOT_FOUND'
      });
    }
    if (notification.userId !== userId) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Access denied to this notification', {
        code: 'NOTIFICATION_ACCESS_FORBIDDEN'
      });
    }
    if (!notification.isRead) {
      await notification.update({ isRead: true, readAt: new Date() });
    }
    return notification;
  }

  async markAllAsRead(userId) {
    const [updatedCount] = await Notification.update(
      { isRead: true, readAt: new Date() },
      { where: { userId, isRead: false } }
    );
    return { updatedCount };
  }

  /**
   * Dispatches notification records across configured channels without ever sending
   * real paid SMS or external email during automated local tests.
   */
  async dispatchPendingForUserEvent({ userId, eventType, payload = {} }) {
    const user = userId ? await User.findByPk(userId, { attributes: ['email', 'emailVerifiedAt'] }) : null;
    const pending = userId
      ? await Notification.findAll({
          where: { userId, dispatchedAt: null },
          limit: 10
        })
      : [];

    for (const notif of pending) {
      const channels = ['IN_APP'];
      if (emailEnabled() && user?.emailVerifiedAt) {
        await sendEmail(user.email, 'BusGo account update', 'You have a new notification. Sign in to BusGo to read it.');
        channels.push('EMAIL');
      }

      await notif.update({ dispatchedAt: new Date() });

      try {
        await dynamodbService.recordNotificationDelivery({
          notificationId: notif.id,
          userId: notif.userId,
          eventType: notif.eventType,
          channel: channels.join(','),
          status: 'DISPATCHED'
        });
      } catch (err) {
        logger.warn('DynamoDB notification delivery log skipped', { error: err.message });
      }
    }

    return {
      userId,
      eventType,
      dispatchedCount: pending.length,
      smsSkippedByCostGuard: true,
      payloadSummary: Boolean(payload)
    };
  }
}

export const notificationService = new NotificationService();
