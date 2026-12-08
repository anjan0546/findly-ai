import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { enforceOrganizationScope } from '../middleware/roleMiddleware.js';
import { uploadItemImage } from '../middleware/uploadMiddleware.js';
import {
  createItem,
  listItems,
  getItemById,
  updateItem,
  retryItemAnalysis,
} from '../controllers/itemController.js';

const router = Router();

router.use(authenticate, enforceOrganizationScope);

router.post('/', uploadItemImage, createItem);
router.get('/', listItems);
router.get('/:id', getItemById);
router.patch('/:id', updateItem);
router.post('/:id/retry-analysis', retryItemAnalysis);

export default router;
