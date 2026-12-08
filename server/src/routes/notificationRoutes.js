import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { enforceOrganizationScope } from '../middleware/roleMiddleware.js';
import {
  listNotifications,
  markNotificationRead,
} from '../controllers/notificationController.js';

const router = Router();

router.use(authenticate, enforceOrganizationScope);

router.get('/', listNotifications);
router.patch('/:id/read', markNotificationRead);

export default router;
