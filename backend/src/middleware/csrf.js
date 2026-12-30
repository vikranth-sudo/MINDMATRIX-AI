import crypto from 'crypto';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const EXEMPT_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/mfa/verify-login',
  '/api/webhooks/events',
]);

export function issueCsrfCookie(res) {
  const token = crypto.randomBytes(32).toString('hex');
  res.cookie('mm_csrf', token, {
    httpOnly: false, // Readable by same-origin frontend JS to send in X-CSRF-Token header
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return token;
}

export function csrfProtection(req, res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  if (EXEMPT_PATHS.has(req.path) || EXEMPT_PATHS.has(req.originalUrl.split('?')[0])) {
    return next();
  }

  // Only enforce CSRF when request is cookie-authenticated (browsers) or when cookie is present
  const hasAuthCookie = Boolean(req.cookies?.mm_access || req.cookies?.mm_refresh);
  const hasBearer = req.headers.authorization?.startsWith('Bearer ');

  if (!hasAuthCookie && hasBearer) {
    // Non-browser API clients using explicit Bearer header are not vulnerable to ambient cookie CSRF
    return next();
  }

  if (hasAuthCookie) {
    const cookieToken = req.cookies?.mm_csrf;
    const headerToken = req.headers['x-csrf-token'];

    if (!cookieToken || !headerToken || cookieToken.length !== String(headerToken).length) {
      logger.security('CSRF_MISSING_OR_MISMATCH', { path: req.originalUrl, ip: req.ip });
      return res.status(403).json({
        success: false,
        error: 'Invalid or missing CSRF token.',
      });
    }

    const match = crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(String(headerToken)));
    if (!match) {
      logger.security('CSRF_INVALID_TOKEN', { path: req.originalUrl, ip: req.ip });
      return res.status(403).json({
        success: false,
        error: 'Invalid CSRF token.',
      });
    }

    // Validate Origin/Referer when present
    const origin = req.headers.origin;
    const allowed = [env.frontendUrl, 'http://localhost:5173', 'http://localhost:5174'];
    if (origin && !allowed.includes(origin)) {
      logger.security('CSRF_ORIGIN_MISMATCH', { origin, path: req.originalUrl });
      return res.status(403).json({
        success: false,
        error: 'Cross-origin request rejected by CSRF policy.',
      });
    }
  }

  next();
}
