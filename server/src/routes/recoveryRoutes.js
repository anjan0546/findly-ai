import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { enforceOrganizationScope } from '../middleware/roleMiddleware.js';
import {
  confirmRecoveryHandover,
  getReceiverCredentials,
  getRecoveryForClaim,
  initiateRecovery,
  verifyHandover,
} from '../controllers/recoveryController.js';

const router = Router();

router.use(authenticate, enforceOrganizationScope);

router.post('/claim/:claimId/session', initiateRecovery);
router.get('/claim/:claimId', getRecoveryForClaim);
router.post('/claim/:claimId/credentials', getReceiverCredentials);
router.post('/verify', verifyHandover);
router.post('/:recoveryId/confirm', confirmRecoveryHandover);

export default router;
