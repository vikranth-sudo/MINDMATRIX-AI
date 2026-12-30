import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

const tempDir = path.resolve('temp');
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

export const ALLOWED_MIME_TYPES = {
  // Documents & Text
  'application/pdf': 'document',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'document',
  'text/plain': 'text',
  'text/markdown': 'text',
  'text/csv': 'text',
  // Images
  'image/png': 'image',
  'image/jpeg': 'image',
  'image/jpg': 'image',
  'image/webp': 'image',
  // Audio
  'audio/mpeg': 'audio',
  'audio/mp3': 'audio',
  'audio/wav': 'audio',
  'audio/x-wav': 'audio',
  'audio/mp4': 'audio',
  'audio/m4a': 'audio',
  'audio/x-m4a': 'audio',
  // Video
  'video/mp4': 'video',
  'video/quicktime': 'video',
  'video/webm': 'video',
};

export const ALLOWED_EXTENSIONS = new Set([
  '.pdf', '.docx', '.txt', '.md', '.csv',
  '.png', '.jpg', '.jpeg', '.webp',
  '.mp3', '.wav', '.m4a',
  '.mp4', '.mov', '.webm',
]);

export function detectFileCategory(mimeType, originalName) {
  const ext = path.extname(originalName || '').toLowerCase();
  if (ALLOWED_MIME_TYPES[mimeType]) {
    return ALLOWED_MIME_TYPES[mimeType];
  }
  if (['.pdf', '.docx'].includes(ext)) return 'document';
  if (['.txt', '.md', '.csv'].includes(ext)) return 'text';
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) return 'image';
  if (['.mp3', '.wav', '.m4a'].includes(ext)) return 'audio';
  if (['.mp4', '.mov', '.webm'].includes(ext)) return 'video';
  return null;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, tempDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const category = detectFileCategory(file.mimetype, file.originalname);
  if (!category || !ALLOWED_EXTENSIONS.has(ext)) {
    req.fileValidationError = `Unsupported file format (${ext || file.mimetype}). Allowed: PDF, DOCX, TXT, PNG, JPG, JPEG, WEBP, MP3, WAV, M4A, MP4, MOV, WEBM.`;
    return cb(null, false);
  }
  cb(null, true);
};

export const uploadMiddleware = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.maxFileSizeMb * 1024 * 1024,
    files: 10,
  },
});
