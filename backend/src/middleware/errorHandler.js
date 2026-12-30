import { logger } from '../utils/logger.js';

export class AppError extends Error {
  constructor(message, statusCode = 500, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || (err.name === 'MulterError' ? 400 : 500);
  const isProd = process.env.NODE_ENV === 'production';

  if (err.name === 'MulterError') {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'File exceeds maximum allowed upload size.'
        : err.message;
    return res.status(400).json({ success: false, error: message });
  }

  logger.error(`${req.method} ${req.originalUrl}: ${err.message}`, {
    statusCode,
    userId: req.user?.id,
  });

  res.status(statusCode).json({
    success: false,
    error: err.isOperational || !isProd ? err.message : 'An unexpected server error occurred.',
  });
}
