import { Router } from 'express';
import {
  generateReport,
  listReports,
  getReport,
  updateReport,
  deleteReport,
  downloadReportPdf,
} from '../controllers/reportController.js';
import { authenticate } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { requirePermission } from '../middleware/rbac.js';
import { validateUuidParam } from '../utils/sanitize.js';

const router = Router();

router.use(authenticate);
router.use(requirePermission('reports:manage'));

router.post('/generate', aiLimiter, generateReport);
router.get('/', listReports);
router.get('/:id', validateUuidParam('id'), getReport);
router.patch('/:id', validateUuidParam('id'), updateReport);
router.delete('/:id', validateUuidParam('id'), deleteReport);
router.get('/:id/pdf', validateUuidParam('id'), downloadReportPdf);

export default router;
