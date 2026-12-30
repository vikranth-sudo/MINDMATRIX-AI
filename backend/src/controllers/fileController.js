import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../models/db.js';
import { detectFileCategory } from '../middleware/upload.js';
import { renameFileSchema } from '../validators/schemas.js';
import { AppError } from '../middleware/errorHandler.js';
import { enqueueFileProcessing } from '../services/processingEngine.js';
import { verifyFileMagicBytes, sanitizeOriginalFilename } from '../utils/fileSecurity.js';
import { sanitizePlainText } from '../utils/sanitize.js';

export async function uploadFiles(req, res, next) {
  const tempPaths = [];
  try {
    if (req.fileValidationError) {
      throw new AppError(req.fileValidationError, 400);
    }
    const files = req.files || [];
    if (!files.length) {
      throw new AppError('No files were uploaded.', 400);
    }

    const createdFiles = [];

    for (const file of files) {
      tempPaths.push(file.path);
      const safeOriginal = sanitizeOriginalFilename(file.originalname);
      const ext = path.extname(safeOriginal).toLowerCase();
      const magicCheck = verifyFileMagicBytes(file.path, ext);
      if (!magicCheck.valid) {
        throw new AppError(`File rejected (${safeOriginal}): ${magicCheck.reason}`, 400);
      }

      const fileType = detectFileCategory(file.mimetype, safeOriginal);
      const fileId = uuidv4();
      const storageKey = `${req.user.id}/${fileId}${ext}`;

      const storedPath = await db.uploadFileToStorage(file.path, storageKey, file.mimetype);

      const record = await db.createFileRecord({
        id: fileId,
        userId: req.user.id,
        fileName: safeOriginal,
        originalName: safeOriginal,
        mimeType: file.mimetype,
        fileType,
        storagePath: storedPath,
        fileSize: file.size,
        processingStatus: 'queued',
        processingProgress: 10,
      });

      await db.logActivity(req.user.id, 'file_upload', `Uploaded ${safeOriginal} (${fileType})`, {
        fileId: record.id,
        fileType,
      });

      // Kick off asynchronous multimodal processing; keeps temp file until processing finishes
      enqueueFileProcessing({
        fileRecord: record,
        localFilePath: file.path,
        userId: req.user.id,
      });

      createdFiles.push(record);
    }

    res.status(201).json({
      success: true,
      data: createdFiles,
      message: `${createdFiles.length} file(s) uploaded and queued for multimodal AI processing.`,
    });
  } catch (err) {
    // Cleanup temp files if upload failed before queuing
    for (const p of tempPaths) {
      if (p && fs.existsSync(p)) {
        try { fs.unlinkSync(p); } catch { /* ignore */ }
      }
    }
    next(err);
  }
}

export async function listFiles(req, res, next) {
  try {
    const { search, type } = req.query;
    const files = await db.listFiles(req.user.id, { search, fileType: type });
    res.json({ success: true, data: files });
  } catch (err) {
    next(err);
  }
}

export async function getFileDetails(req, res, next) {
  try {
    const file = await db.getFileById(req.params.id, req.user.id);
    if (!file) {
      throw new AppError('File not found.', 404);
    }
    const chunks = await db.getChunksByFileIds(req.user.id, [file.id]);
    const previewUrl = await db.getFilePublicOrSignedUrl(file.storage_path);

    res.json({
      success: true,
      data: {
        ...file,
        previewUrl,
        chunks,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getFileStatus(req, res, next) {
  try {
    const file = await db.getFileById(req.params.id, req.user.id);
    if (!file) {
      throw new AppError('File not found.', 404);
    }
    res.json({
      success: true,
      data: {
        id: file.id,
        fileName: file.file_name,
        processingStatus: file.processing_status,
        processingProgress: file.processing_progress,
        errorMessage: file.error_message,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function renameFile(req, res, next) {
  try {
    const parsed = renameFileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(', '),
      });
    }
    const cleanFileName = sanitizePlainText(sanitizeOriginalFilename(parsed.data.fileName));

    const existing = await db.getFileById(req.params.id, req.user.id);
    if (!existing) {
      throw new AppError('File not found.', 404);
    }

    const updated = await db.updateFileRecord(req.params.id, req.user.id, {
      file_name: cleanFileName,
    });
    await db.logActivity(req.user.id, 'file_rename', `Renamed ${existing.file_name} to ${cleanFileName}`);

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function downloadFile(req, res, next) {
  try {
    const existing = await db.getFileById(req.params.id, req.user.id);
    if (!existing) {
      throw new AppError('File not found.', 404);
    }

    const buffer = await db.downloadFileFromStorage(existing.storage_path);
    const safeName = sanitizeOriginalFilename(existing.file_name);
    res.setHeader('Content-Type', existing.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function deleteFile(req, res, next) {
  try {
    const existing = await db.getFileById(req.params.id, req.user.id);
    if (!existing) {
      throw new AppError('File not found.', 404);
    }

    await db.deleteFileFromStorage(existing.storage_path);
    await db.deleteFile(req.params.id, req.user.id);
    await db.logActivity(req.user.id, 'file_delete', `Deleted ${existing.file_name}`);

    res.json({ success: true, message: 'File deleted successfully.' });
  } catch (err) {
    next(err);
  }
}
