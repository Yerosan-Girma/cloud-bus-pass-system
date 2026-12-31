import { Router } from 'express';
import * as ticketController from '../../controllers/ticket.controller.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { USER_ROLES } from '../../constants/index.js';

const router = Router();

router.use(authenticate, authorize(USER_ROLES.INSPECTOR, USER_ROLES.OPERATOR, USER_ROLES.ADMIN));

router.get('/trips', ticketController.listAssignedTrips);
router.get('/validations', ticketController.listValidationHistory);

export default router;
