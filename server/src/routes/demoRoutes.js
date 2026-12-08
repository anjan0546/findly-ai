import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { enforceOrganizationScope } from '../middleware/roleMiddleware.js';
import {
  clearDemoData,
  getDemoStatus,
  seedDemoData,
} from '../controllers/demoController.js';

const router = Router();

router.use(authenticate, enforceOrganizationScope);

router.get('/status', getDemoStatus);
router.post('/seed', seedDemoData);
router.delete('/', clearDemoData);

export default router;
