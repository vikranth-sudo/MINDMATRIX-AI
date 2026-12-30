import fs from 'fs';
import { db } from '../models/db.js';
import { geminiService } from './geminiService.js';
import { processDocumentOrText } from './documentProcessor.js';
import { processImage } from './imageProcessor.js';
import { processAudio } from './audioProcessor.js';
import { processVideo } from './videoProcessor.js';

const activeJobs = new Set();

export function enqueueFileProcessing({ fileRecord, localFilePath, userId }) {
  if (activeJobs.has(fileRecord.id)) {
    return;
  }
  activeJobs.add(fileRecord.id);

  // Run asynchronously so upload endpoint returns immediately with queued status
  setImmediate(async () => {
    try {
      await db.updateFileRecord(fileRecord.id, userId, {
        processing_status: 'processing',
        processing_progress: 25,
      });

      let result;
      const params = {
        filePath: localFilePath,
        mimeType: fileRecord.mime_type,
        originalName: fileRecord.file_name,
      };

      switch (fileRecord.file_type) {
        case 'document':
        case 'text':
          result = await processDocumentOrText(params);
          break;
        case 'image':
          result = await processImage(params);
          break;
        case 'audio':
          result = await processAudio(params);
          break;
        case 'video':
          result = await processVideo(params);
          break;
        default:
          throw new Error(`Unsupported file modality: ${fileRecord.file_type}`);
      }

      await db.updateFileRecord(fileRecord.id, userId, {
        processing_progress: 70,
      });

      // Generate vector embeddings for each chunk
      const enrichedChunks = [];
      for (const chunk of result.chunks) {
        const embedding = await geminiService.embedText(chunk.content);
        enrichedChunks.push({
          ...chunk,
          fileId: fileRecord.id,
          userId,
          embedding,
        });
      }

      await db.insertContentChunks(enrichedChunks);

      await db.updateFileRecord(fileRecord.id, userId, {
        processing_status: 'completed',
        processing_progress: 100,
        extracted_summary: result.summary,
        extracted_metadata: result.metadata,
      });

      await db.logActivity(
        userId,
        'file_processed',
        `Completed ${fileRecord.file_type} intelligence extraction for ${fileRecord.file_name} (${enrichedChunks.length} chunks)`,
        { fileId: fileRecord.id, chunkCount: enrichedChunks.length }
      );
    } catch (err) {
      console.error(`[Processing Failed] File ${fileRecord.id}:`, err.message);
      await db.updateFileRecord(fileRecord.id, userId, {
        processing_status: 'failed',
        processing_progress: 0,
        error_message: err.message,
      });
      await db.logActivity(
        userId,
        'file_failed',
        `Processing failed for ${fileRecord.file_name}: ${err.message}`,
        { fileId: fileRecord.id }
      );
    } finally {
      activeJobs.delete(fileRecord.id);
      if (localFilePath && fs.existsSync(localFilePath)) {
        try {
          fs.unlinkSync(localFilePath);
        } catch {
          // ignore temp cleanup errors
        }
      }
    }
  });
}
