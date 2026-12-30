import { Router } from 'express';
import { chat, summarize, analyze, extract, semanticSearch } from '../controllers/aiController.js';
import { authenticate } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { requirePermission } from '../middleware/rbac.js';

const router = Router();

router.use(authenticate);
router.use(requirePermission('ai:use'));
router.use(aiLimiter);

router.post('/chat', chat);
router.post('/summarize', summarize);
router.post('/analyze', analyze);
router.post('/extract', extract);
router.post('/search', semanticSearch);

export default router;
