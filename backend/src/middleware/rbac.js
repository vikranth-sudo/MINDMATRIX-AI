import { db } from '../models/db.js';
import { logger } from '../utils/logger.js';

export const ROLE_PERMISSIONS = {
  member: new Set([
    'files:read',
    'files:write',
    'files:delete',
    'ai:use',
    'conversations:manage',
    'reports:manage',
    'security:read_summary',
  ]),
  admin: new Set([
    'files:read',
    'files:write',
    'files:delete',
    'ai:use',
    'conversations:manage',
    'reports:manage',
    'security:read_summary',
    'security:admin',
    'users:manage',
  ]),
};

export function requirePermission(permission) {
  return async (req, res, next) => {
    try {
      if (!req.user?.id) {
        return res.status(401).json({ success: false, error: 'Authentication required.' });
      }
      const profile = await db.getProfile(req.user.id);
      const role = profile?.role || 'member';
      const perms = ROLE_PERMISSIONS[role];

      if (!perms || !perms.has(permission)) {
        logger.security('RBAC_DENIED', { userId: req.user.id, role, permission, path: req.originalUrl });
        return res.status(403).json({
          success: false,
          error: 'Forbidden: insufficient permissions for this operation.',
        });
      }

      req.user.role = role;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRole(...allowedRoles) {
  return async (req, res, next) => {
    try {
      if (!req.user?.id) {
        return res.status(401).json({ success: false, error: 'Authentication required.' });
      }
      const profile = await db.getProfile(req.user.id);
      const role = profile?.role || 'member';

      if (!allowedRoles.includes(role)) {
        logger.security('RBAC_ROLE_DENIED', { userId: req.user.id, role, allowedRoles, path: req.originalUrl });
        return res.status(403).json({
          success: false,
          error: 'Forbidden: administrative role required.',
        });
      }

      req.user.role = role;
      next();
    } catch (err) {
      next(err);
    }
  };
}
