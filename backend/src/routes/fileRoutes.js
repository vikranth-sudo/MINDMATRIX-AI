import { Router } from 'express';
import {
  uploadFiles,
  listFiles,
  getFileDetails,
  getFileStatus,
  renameFile,
  downloadFile,
  deleteFile,
} from '../controllers/fileController.js';
import { authenticate } from '../middleware/auth.js';
import { uploadMiddleware } from '../middleware/upload.js';
import { requirePermission } from '../middleware/rbac.js';
import { validateUuidParam } from '../utils/sanitize.js';

const router = Router();

router.use(authenticate);

router.post('/upload', requirePermission('files:write'), uploadMiddleware.array('files', 10), uploadFiles);
router.get('/', requirePermission('files:read'), listFiles);
router.get('/:id', validateUuidParam('id'), requirePermission('files:read'), getFileDetails);
router.get('/:id/status', validateUuidParam('id'), requirePermission('files:read'), getFileStatus);
router.get('/:id/download', validateUuidParam('id'), requirePermission('files:read'), downloadFile);
router.patch('/:id', validateUuidParam('id'), requirePermission('files:write'), renameFile);
router.delete('/:id', validateUuidParam('id'), requirePermission('files:delete'), deleteFile);

export default router;
