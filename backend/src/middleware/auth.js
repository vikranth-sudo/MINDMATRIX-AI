import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

// In-memory JTI revocation list for logged-out short-lived access tokens
const revokedJtis = new Map();

export function revokeAccessTokenJti(jti, expSeconds) {
  if (!jti) return;
  revokedJtis.set(jti, (expSeconds || Math.floor(Date.now() / 1000) + 900) * 1000);
  if (revokedJtis.size > 2000) {
    const now = Date.now();
    for (const [k, exp] of revokedJtis.entries()) {
      if (exp < now) revokedJtis.delete(k);
    }
  }
}

export function authenticate(req, res, next) {
  try {
    let token = req.cookies?.mm_access || null;

    if (!token) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.split(' ')[1];
      }
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required.',
      });
    }

    const decoded = jwt.verify(token, env.jwtSecret, {
      algorithms: ['HS256'],
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
    });

    if (decoded.tokenType !== 'access') {
      return res.status(401).json({ success: false, error: 'Invalid token type.' });
    }

    if (decoded.jti && revokedJtis.has(decoded.jti)) {
      return res.status(401).json({ success: false, error: 'Session has been revoked.' });
    }

    req.user = {
      id: decoded.userId,
      email: decoded.email,
      jti: decoded.jti,
      exp: decoded.exp,
    };
    next();
  } catch (err) {
    logger.security('AUTH_TOKEN_REJECTED', { reason: err.message, path: req.originalUrl });
    return res.status(401).json({
      success: false,
      error: 'Invalid or expired authentication token.',
    });
  }
}
