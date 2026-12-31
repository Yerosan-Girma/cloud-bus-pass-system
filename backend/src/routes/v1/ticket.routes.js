import { Router } from 'express';
import * as ticketController from '../../controllers/ticket.controller.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { USER_ROLES } from '../../constants/index.js';
import {
  ticketIdParamSchema,
  listMyTicketsSchema,
  validateTicketSchema,
  reissueTicketSchema
} from '../../validators/ticket.validator.js';

const router = Router();

router.use(authenticate);

router.get('/me', validate(listMyTicketsSchema), ticketController.getMyTickets);
router.post(
  '/validate',
  authorize(USER_ROLES.INSPECTOR, USER_ROLES.OPERATOR, USER_ROLES.ADMIN),
  validate(validateTicketSchema),
  ticketController.validateTicket
);
router.get('/:id', validate(ticketIdParamSchema), ticketController.getTicketById);
router.get('/:id/download', validate(ticketIdParamSchema), ticketController.downloadTicket);
router.get('/:id/pdf', validate(ticketIdParamSchema), ticketController.streamTicketPdf);
router.post('/:id/reissue', validate(reissueTicketSchema), ticketController.reissueTicket);

export default router;
