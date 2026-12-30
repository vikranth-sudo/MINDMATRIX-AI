import { Router } from 'express';
import { getSecurityStatus } from '../controllers/securityController.js';
import { authenticate } from '../middleware/auth.js';
import { requirePermission } from '../middleware/rbac.js';

const router = Router();

router.use(authenticate);
router.get('/status', requirePermission('security:read_summary'), getSecurityStatus);

export default router;
