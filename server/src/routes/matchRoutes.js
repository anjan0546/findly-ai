import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { enforceOrganizationScope } from '../middleware/roleMiddleware.js';
import {
  listMatches,
  getMatchById,
  rematchItem,
  dismissMatch,
} from '../controllers/matchController.js';

const router = Router();

router.use(authenticate, enforceOrganizationScope);

router.get('/', listMatches);
router.get('/:id', getMatchById);
router.post('/rematch/:itemId', rematchItem);
router.patch('/:id/dismiss', dismissMatch);

export default router;
