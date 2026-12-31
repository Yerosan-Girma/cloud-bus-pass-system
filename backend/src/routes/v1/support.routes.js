import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import Joi from 'joi';
import { SupportTicket } from '../../models/supportTicket.model.js';
import { Notification, sequelize } from '../../models/index.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';

const router = Router();
const admin = [authenticate, authorize('ADMIN')];
const params = Joi.object({ id: Joi.string().uuid().required() });
const message = Joi.string().trim().min(2).max(4000).required();
const query = Joi.object({ page: Joi.number().integer().min(1).default(1) });
const field = Joi.string().trim().min(2).max(150).required();
router.post('/support', rateLimit({ windowMs: 60000, limit: 8 }),
  (req, res, next) => req.headers.authorization ? authenticate(req, res, next) : next(),
  validate({ body: Joi.object({
    name: field, email: Joi.string().email({ tlds: false }).max(254).required(),
    subject: field, category: field, message
  }) }),
  asyncHandler(async (req, res) => {
    const ticket = await SupportTicket.create({ ...req.body, userId: req.user?.id || null });
    res.status(201).json({ data: { id: ticket.id } });
  }));

const list = (all) => asyncHandler(async (req, res) => {
  const result = await SupportTicket.findAndCountAll({
    where: all ? {} : { userId: req.user.id },
    order: [['updatedAt', 'DESC'], ['id', 'ASC']],
    limit: 20, offset: 20 * (req.query.page - 1)
  });
  res.json({ data: result });
});
router.get('/support/me', authenticate, validate({ query }), list(false));
router.get('/admin/support', ...admin, validate({ query }), list(true));

const update = asyncHandler(async (req, res) => {
  const ticket = await sequelize.transaction(async transaction => {
    const row = await SupportTicket.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!row) throw new ApiError(404, 'Inquiry not found');
    if (req.body.message) {
      if (!row.userId) throw new ApiError(409, 'Guest inquiries require email follow-up');
      row.replies = [...row.replies, { message: req.body.message, sentAt: new Date(), authorId: req.user.id }];
      row.status = 'IN_PROGRESS';
      await Notification.create({
        userId: row.userId, eventType: 'SUPPORT_REPLY', title: 'New support reply',
        message: row.subject, metadata: { inquiryId: row.id }
      }, { transaction });
    } else row.status = req.body.status;
    return row.save({ transaction });
  });
  res.json({ data: ticket });
});
router.patch('/admin/support/:id', ...admin, validate({ params, body: Joi.object({
  status: Joi.string().valid('OPEN','IN_PROGRESS','RESOLVED').required()
}) }), update);
router.post('/admin/support/:id/replies', ...admin, validate({ params, body: Joi.object({ message }) }), update);
export default router;
