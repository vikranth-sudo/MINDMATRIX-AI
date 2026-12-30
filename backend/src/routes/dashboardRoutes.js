import { Router } from 'express';
import { getDashboardOverview, getActivityLogs } from '../controllers/dashboardController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/overview', getDashboardOverview);
router.get('/activity', getActivityLogs);

export default router;
