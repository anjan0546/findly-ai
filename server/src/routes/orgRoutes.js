import { Router } from 'express';
import { getPublicOrganizations, getCurrentOrganization } from '../controllers/orgController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/public', getPublicOrganizations);
router.get('/current', authenticate, getCurrentOrganization);

export default router;
