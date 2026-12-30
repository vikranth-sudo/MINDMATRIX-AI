const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(id) {
  return typeof id === 'string' && UUID_REGEX.test(id);
}

export function validateUuidParam(paramName = 'id') {
  return (req, res, next) => {
    const val = req.params[paramName];
    if (!isValidUuid(val)) {
      return res.status(400).json({
        success: false,
        error: `Invalid ${paramName} format.`,
      });
    }
    next();
  };
}

export function sanitizePlainText(input) {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/on\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/\x00/g, '')
    .trim();
}

export function sanitizeSearchQuery(q) {
  if (typeof q !== 'string') return '';
  // Strip SQL/PostgREST filter operators and control characters
  return q.replace(/[%_\\;\x00-\x1f]/g, ' ').trim().slice(0, 500);
}
