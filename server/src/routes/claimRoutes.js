import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { enforceOrganizationScope } from '../middleware/roleMiddleware.js';
import {
  createClaim,
  listClaims,
  getClaimById,
  submitClaimAnswers,
  getClaimForReview,
  reviewClaim,
} from '../controllers/claimController.js';

const router = Router();

router.use(authenticate, enforceOrganizationScope);

router.post('/', createClaim);
router.get('/', listClaims);
router.get('/:id', getClaimById);
router.post('/:id/answers', submitClaimAnswers);
router.get('/:id/review', getClaimForReview);
router.patch('/:id/review', reviewClaim);

export default router;
