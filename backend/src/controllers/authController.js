import crypto from 'crypto';
import argon2 from 'argon2';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import QRCode from 'qrcode';
import { generateSecret, generateURI, verify as verifyTotp } from 'otplib';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/db.js';
import { env } from '../config/env.js';
import { registerSchema, loginSchema, updateProfileSchema } from '../validators/schemas.js';
import { AppError } from '../middleware/errorHandler.js';
import { revokeAccessTokenJti } from '../middleware/auth.js';
import { issueCsrfCookie } from '../middleware/csrf.js';
import { logger } from '../utils/logger.js';
import { sanitizePlainText } from '../utils/sanitize.js';

// Progressive temporary lockout tracker (5 failed attempts -> 5 min lockout)
const loginAttempts = new Map();
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000;

function getAttemptKey(email, ip) {
  return `${email}:${ip}`;
}

function checkLockout(email, ip) {
  const key = getAttemptKey(email, ip);
  const entry = loginAttempts.get(key);
  if (!entry) return;
  if (entry.lockedUntil && Date.now() < entry.lockedUntil) {
    const waitSec = Math.ceil((entry.lockedUntil - Date.now()) / 1000);
    throw new AppError(`Too many failed login attempts. Try again in ${waitSec} seconds.`, 429);
  }
  if (entry.lockedUntil && Date.now() >= entry.lockedUntil) {
    loginAttempts.delete(key);
  }
}

function recordFailedAttempt(email, ip) {
  const key = getAttemptKey(email, ip);
  const entry = loginAttempts.get(key) || { count: 0, lockedUntil: null };
  entry.count += 1;
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    entry.lockedUntil = Date.now() + LOCKOUT_MS;
    logger.security('PROGRESSIVE_LOCKOUT_TRIGGERED', { email, ip });
  }
  loginAttempts.set(key, entry);
}

function clearFailedAttempts(email, ip) {
  loginAttempts.delete(getAttemptKey(email, ip));
}

async function hashPassword(plain) {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

async function verifyPasswordWithUpgrade(user, plainPassword) {
  const stored = user.password_hash || '';
  if (stored.startsWith('$argon2')) {
    return argon2.verify(stored, plainPassword);
  }
  // Legacy bcrypt hash verification + transparent upgrade to Argon2id
  const valid = await bcrypt.compare(plainPassword, stored);
  if (valid) {
    const upgradedHash = await hashPassword(plainPassword);
    await db.updateUserPasswordHash(user.id, upgradedHash);
  }
  return valid;
}

function signAccessToken(user) {
  const jti = uuidv4();
  return jwt.sign(
    { userId: user.id, email: user.email, tokenType: 'access', jti },
    env.jwtSecret,
    {
      algorithm: 'HS256',
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
      expiresIn: env.accessTokenExpiresIn,
    }
  );
}

function signMfaChallengeToken(user) {
  return jwt.sign(
    { userId: user.id, email: user.email, tokenType: 'mfa_challenge' },
    env.jwtSecret,
    {
      algorithm: 'HS256',
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
      expiresIn: '5m',
    }
  );
}

async function issueSessionCookies(res, user) {
  const accessToken = signAccessToken(user);
  const refreshId = uuidv4();
  const refreshRaw = crypto.randomBytes(48).toString('hex');
  const refreshToken = `${refreshId}.${refreshRaw}`;
  const refreshHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

  await db.saveRefreshToken({
    id: refreshId,
    userId: user.id,
    tokenHash: refreshHash,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  });

  const cookieBase = {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
  };

  res.cookie('mm_access', accessToken, { ...cookieBase, maxAge: 15 * 60 * 1000 });
  res.cookie('mm_refresh', refreshToken, { ...cookieBase, maxAge: 7 * 24 * 60 * 60 * 1000 });
  issueCsrfCookie(res);

  return accessToken;
}

export async function getCsrfToken(req, res) {
  const csrfToken = issueCsrfCookie(res);
  res.json({ success: true, data: { csrfToken } });
}

export async function register(req, res, next) {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(', '),
      });
    }

    const { email, password } = parsed.data;
    const fullName = sanitizePlainText(parsed.data.fullName);
    const existing = await db.findUserByEmail(email);
    if (existing) {
      // Enumeration-safe consistent error
      throw new AppError('Unable to register with the provided credentials.', 409);
    }

    const passwordHash = await hashPassword(password);
    const { user, profile } = await db.createUser({ email, passwordHash, fullName });

    await db.logActivity(user.id, 'auth_register', 'Created MINDMATRIX AI account');
    await issueSessionCookies(res, user);

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          createdAt: user.created_at,
          mfaEnabled: false,
          profile,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(', '),
      });
    }

    const { email, password } = parsed.data;
    checkLockout(email, req.ip);

    const user = await db.findUserByEmail(email);
    if (!user) {
      recordFailedAttempt(email, req.ip);
      logger.security('AUTH_LOGIN_FAILED', { email, ip: req.ip });
      throw new AppError('Invalid email or password.', 401);
    }

    const valid = await verifyPasswordWithUpgrade(user, password);
    if (!valid) {
      recordFailedAttempt(email, req.ip);
      logger.security('AUTH_LOGIN_FAILED', { email, ip: req.ip });
      throw new AppError('Invalid email or password.', 401);
    }

    clearFailedAttempts(email, req.ip);

    if (user.mfa_enabled) {
      const challengeToken = signMfaChallengeToken(user);
      return res.json({
        success: true,
        data: {
          mfaRequired: true,
          challengeToken,
        },
      });
    }

    const profile = await db.getProfile(user.id);
    await db.logActivity(user.id, 'auth_login', 'Signed in to MINDMATRIX AI');
    await issueSessionCookies(res, user);

    res.json({
      success: true,
      data: {
        mfaRequired: false,
        user: {
          id: user.id,
          email: user.email,
          createdAt: user.created_at,
          mfaEnabled: Boolean(user.mfa_enabled),
          profile,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function refreshSession(req, res, next) {
  try {
    const raw = req.cookies?.mm_refresh;
    if (!raw || !raw.includes('.')) {
      return res.status(401).json({ success: false, error: 'Refresh token missing.' });
    }

    const [tokenId] = raw.split('.');
    const stored = await db.findRefreshToken(tokenId);
    if (!stored) {
      return res.status(401).json({ success: false, error: 'Invalid refresh token.' });
    }

    // Reuse detection: if a revoked token is presented, revoke all user sessions
    if (stored.revoked) {
      logger.security('REFRESH_TOKEN_REUSE_DETECTED', { userId: stored.user_id, tokenId });
      await db.revokeAllUserRefreshTokens(stored.user_id);
      res.clearCookie('mm_access', { path: '/' });
      res.clearCookie('mm_refresh', { path: '/' });
      return res.status(401).json({ success: false, error: 'Session compromised; all sessions revoked.' });
    }

    if (new Date(stored.expires_at).getTime() < Date.now()) {
      await db.revokeRefreshToken(tokenId);
      return res.status(401).json({ success: false, error: 'Refresh token expired.' });
    }

    const providedHash = crypto.createHash('sha256').update(raw).digest('hex');
    if (
      providedHash.length !== stored.token_hash.length ||
      !crypto.timingSafeEqual(Buffer.from(providedHash), Buffer.from(stored.token_hash))
    ) {
      return res.status(401).json({ success: false, error: 'Invalid refresh token.' });
    }

    // Rotate token
    await db.revokeRefreshToken(tokenId);
    const user = await db.findUserById(stored.user_id);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Account not found.' });
    }

    await issueSessionCookies(res, user);
    res.json({ success: true, message: 'Session refreshed.' });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res, next) {
  try {
    if (req.user?.jti) {
      revokeAccessTokenJti(req.user.jti, req.user.exp);
    }
    const rawRefresh = req.cookies?.mm_refresh;
    if (rawRefresh && rawRefresh.includes('.')) {
      const [tokenId] = rawRefresh.split('.');
      await db.revokeRefreshToken(tokenId);
    }

    res.clearCookie('mm_access', { path: '/' });
    res.clearCookie('mm_refresh', { path: '/' });
    res.clearCookie('mm_csrf', { path: '/' });

    res.json({ success: true, message: 'Logged out securely.' });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    const user = await db.findUserById(req.user.id);
    if (!user) {
      throw new AppError('User account not found.', 404);
    }
    const fullUser = await db.findUserByEmail(user.email);
    const profile = await db.getProfile(req.user.id);
    if (!req.cookies?.mm_csrf) {
      issueCsrfCookie(res);
    }

    res.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        createdAt: user.created_at,
        mfaEnabled: Boolean(fullUser?.mfa_enabled),
        profile,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(', '),
      });
    }

    // Explicitly whitelist updatable fields — never allow role escalation
    const safeUpdates = {};
    if (parsed.data.fullName !== undefined) {
      safeUpdates.fullName = sanitizePlainText(parsed.data.fullName);
    }
    if (parsed.data.preferences !== undefined) {
      safeUpdates.preferences = parsed.data.preferences;
    }

    const profile = await db.updateProfile(req.user.id, safeUpdates);
    if (!profile) {
      throw new AppError('Profile not found.', 404);
    }

    await db.logActivity(req.user.id, 'profile_update', 'Updated profile settings');
    res.json({ success: true, data: profile });
  } catch (err) {
    next(err);
  }
}

// --- MFA (TOTP + Hashed Recovery Codes) ---
export async function setupMfa(req, res, next) {
  try {
    const user = await db.findUserById(req.user.id);
    if (!user) throw new AppError('User not found.', 404);

    const secret = generateSecret();
    const otpauthUrl = generateURI({
      issuer: 'MINDMATRIX AI',
      label: user.email,
      secret,
    });
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl);

    // Store pending secret without enabling MFA until verified
    await db.updateUserMfa(user.id, { mfaSecret: secret, mfaEnabled: false });

    res.json({
      success: true,
      data: {
        qrDataUrl,
        otpauthUrl,
        manualKey: secret,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function verifySetupMfa(req, res, next) {
  try {
    const { code } = req.body || {};
    if (!code || !/^\d{6}$/.test(String(code).trim())) {
      throw new AppError('A valid 6-digit authenticator code is required.', 400);
    }

    const userMe = await db.findUserById(req.user.id);
    const fullUser = await db.findUserByEmail(userMe.email);
    if (!fullUser?.mfa_secret) {
      throw new AppError('MFA setup has not been initiated.', 400);
    }

    const result = await verifyTotp({ token: String(code).trim(), secret: fullUser.mfa_secret });
    if (!result?.valid) {
      throw new AppError('Invalid or expired verification code.', 400);
    }

    // Generate 8 single-use backup recovery codes & store only Argon2id hashes
    const recoveryCodes = Array.from({ length: 8 }, () =>
      crypto.randomBytes(5).toString('hex').toUpperCase()
    );
    const recoveryHashes = await Promise.all(recoveryCodes.map((c) => hashPassword(c)));

    await db.updateUserMfa(fullUser.id, {
      mfaEnabled: true,
      mfaRecoveryHashes: recoveryHashes,
    });

    await db.logActivity(fullUser.id, 'mfa_enabled', 'Enabled TOTP Multi-Factor Authentication');

    res.json({
      success: true,
      data: {
        mfaEnabled: true,
        recoveryCodes,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyMfaLogin(req, res, next) {
  try {
    const { challengeToken, code } = req.body || {};
    if (!challengeToken || !code) {
      throw new AppError('Challenge token and verification code are required.', 400);
    }

    let decoded;
    try {
      decoded = jwt.verify(challengeToken, env.jwtSecret, {
        algorithms: ['HS256'],
        issuer: env.jwtIssuer,
        audience: env.jwtAudience,
      });
    } catch {
      throw new AppError('MFA challenge expired or invalid.', 401);
    }

    if (decoded.tokenType !== 'mfa_challenge') {
      throw new AppError('Invalid challenge token type.', 401);
    }

    checkLockout(`mfa:${decoded.email}`, req.ip);

    const user = await db.findUserByEmail(decoded.email);
    if (!user || !user.mfa_enabled || !user.mfa_secret) {
      throw new AppError('MFA is not active for this account.', 400);
    }

    const cleanCode = String(code).trim();
    let verified = false;

    if (/^\d{6}$/.test(cleanCode)) {
      const totpRes = await verifyTotp({ token: cleanCode, secret: user.mfa_secret });
      verified = Boolean(totpRes?.valid);
    } else if (Array.isArray(user.mfa_recovery_hashes) && user.mfa_recovery_hashes.length > 0) {
      // Check single-use backup recovery code
      const upperCode = cleanCode.toUpperCase();
      for (let i = 0; i < user.mfa_recovery_hashes.length; i++) {
        if (await argon2.verify(user.mfa_recovery_hashes[i], upperCode)) {
          verified = true;
          const remaining = user.mfa_recovery_hashes.filter((_, idx) => idx !== i);
          await db.updateUserMfa(user.id, { mfaRecoveryHashes: remaining });
          break;
        }
      }
    }

    if (!verified) {
      recordFailedAttempt(`mfa:${decoded.email}`, req.ip);
      logger.security('MFA_LOGIN_FAILED', { userId: user.id, ip: req.ip });
      throw new AppError('Invalid MFA or recovery code.', 401);
    }

    clearFailedAttempts(`mfa:${decoded.email}`, req.ip);
    const profile = await db.getProfile(user.id);
    await db.logActivity(user.id, 'auth_login_mfa', 'Completed MFA sign-in');
    await issueSessionCookies(res, user);

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          createdAt: user.created_at,
          mfaEnabled: true,
          profile,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function disableMfa(req, res, next) {
  try {
    const { password, code } = req.body || {};
    if (!password || !code) {
      throw new AppError('Password and current TOTP code are required to disable MFA.', 400);
    }

    const userMe = await db.findUserById(req.user.id);
    const user = await db.findUserByEmail(userMe.email);
    const validPass = await verifyPasswordWithUpgrade(user, password);
    if (!validPass) {
      throw new AppError('Invalid password.', 401);
    }

    const totpRes = await verifyTotp({ token: String(code).trim(), secret: user.mfa_secret });
    if (!totpRes?.valid) {
      throw new AppError('Invalid authenticator code.', 401);
    }

    await db.updateUserMfa(user.id, {
      mfaEnabled: false,
      mfaSecret: null,
      mfaRecoveryHashes: [],
    });
    await db.logActivity(user.id, 'mfa_disabled', 'Disabled Multi-Factor Authentication');

    res.json({ success: true, data: { mfaEnabled: false } });
  } catch (err) {
    next(err);
  }
}
