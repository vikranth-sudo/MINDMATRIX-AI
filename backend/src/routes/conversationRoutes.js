import { Router } from 'express';
import {
  listConversations,
  createConversation,
  getConversation,
  updateConversation,
  deleteConversation,
} from '../controllers/conversationController.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';
import { validateUuidParam } from '../utils/sanitize.js';

const router = Router();

router.use(authenticate);
router.use(requirePermission('conversations:manage'));

router.get('/', listConversations);
router.post('/', createConversation);
router.get('/:id', validateUuidParam('id'), getConversation);
router.patch('/:id', validateUuidParam('id'), updateConversation);
router.delete('/:id', validateUuidParam('id'), deleteConversation);

export default router;
