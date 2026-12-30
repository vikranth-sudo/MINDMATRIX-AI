const SENSITIVE_KEYS = new Set([
  'password',
  'password_hash',
  'passwordHash',
  'newPassword',
  'currentPassword',
  'token',
  'accessToken',
  'refreshToken',
  'jwt',
  'secret',
  'jwtSecret',
  'apiKey',
  'geminiApiKey',
  'supabaseServiceRoleKey',
  'authorization',
  'cookie',
  'set-cookie',
  'mfaSecret',
  'mfa_secret',
  'recoveryCodes',
  'x-webhook-signature',
]);

export function sanitizeLogString(value) {
  if (typeof value !== 'string') return String(value ?? '');
  return value.replace(/[\r\n\t\x00-\x1f\x7f]/g, ' ').slice(0, 1000);
}

export function redactSensitive(obj, depth = 0) {
  if (depth > 5 || obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') {
    // Redact Bearer tokens or key=secret patterns
    return sanitizeLogString(
      obj
        .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
        .replace(/AQ\.[A-Za-z0-9\-_]+/g, '[REDACTED_API_KEY]')
        .replace(/sb_(secret|publishable)_[A-Za-z0-9\-_]+/g, '[REDACTED_SUPABASE_KEY]')
    );
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => redactSensitive(item, depth + 1));
  }
  if (typeof obj === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(obj)) {
      if (SENSITIVE_KEYS.has(k) || /secret|password|token|key|auth|cookie/i.test(k)) {
        clean[k] = '[REDACTED]';
      } else {
        clean[k] = redactSensitive(v, depth + 1);
      }
    }
    return clean;
  }
  return obj;
}

export const logger = {
  info(message, meta) {
    const line = `[INFO] ${new Date().toISOString()} ${sanitizeLogString(message)}`;
    if (meta) {
      console.log(line, JSON.stringify(redactSensitive(meta)));
    } else {
      console.log(line);
    }
  },
  warn(message, meta) {
    const line = `[WARN] ${new Date().toISOString()} ${sanitizeLogString(message)}`;
    if (meta) {
      console.warn(line, JSON.stringify(redactSensitive(meta)));
    } else {
      console.warn(line);
    }
  },
  error(message, meta) {
    const line = `[ERROR] ${new Date().toISOString()} ${sanitizeLogString(message)}`;
    if (meta) {
      console.error(line, JSON.stringify(redactSensitive(meta)));
    } else {
      console.error(line);
    }
  },
  security(event, meta) {
    const line = `[SECURITY] ${new Date().toISOString()} ${sanitizeLogString(event)}`;
    console.warn(line, JSON.stringify(redactSensitive(meta || {})));
  },
};
