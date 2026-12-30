import { Router } from 'express';
import {
  register,
  login,
  logout,
  refreshSession,
  getCsrfToken,
  getMe,
  updateProfile,
  setupMfa,
  verifySetupMfa,
  verifyMfaLogin,
  disableMfa,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.get('/csrf-token', getCsrfToken);
router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/refresh', authLimiter, refreshSession);
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, getMe);
router.patch('/profile', authenticate, updateProfile);

// MFA endpoints
router.post('/mfa/setup', authenticate, setupMfa);
router.post('/mfa/verify-setup', authenticate, verifySetupMfa);
router.post('/mfa/verify-login', authLimiter, verifyMfaLogin);
router.post('/mfa/disable', authenticate, disableMfa);

export default router;
