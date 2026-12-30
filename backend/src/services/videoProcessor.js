import ffmpeg from 'fluent-ffmpeg';
import ffmpegStatic from 'ffmpeg-static';
import fs from 'fs';
import path from 'path';
import { geminiService } from './geminiService.js';
import { chunkText } from '../utils/chunker.js';

if (ffmpegStatic) {
  ffmpeg.setFfmpegPath(ffmpegStatic);
}

function probeVideoMetadata(filePath) {
  return new Promise((resolve) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err || !metadata) {
        resolve({ durationSeconds: 0, width: null, height: null, codec: null });
        return;
      }
      const videoStream = metadata.streams?.find((s) => s.codec_type === 'video');
      resolve({
        durationSeconds: Math.round(metadata.format?.duration || 0),
        width: videoStream?.width || null,
        height: videoStream?.height || null,
        codec: videoStream?.codec_name || null,
      });
    });
  });
}

function extractKeyframes(filePath, outDir, count = 4) {
  return new Promise((resolve) => {
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    ffmpeg(filePath)
      .on('end', () => {
        const files = fs
          .readdirSync(outDir)
          .filter((f) => f.endsWith('.jpg'))
          .sort()
          .map((f) => path.join(outDir, f));
        resolve(files);
      })
      .on('error', () => resolve([]))
      .screenshots({
        count,
        folder: outDir,
        filename: 'frame-%02d.jpg',
        size: '960x?',
      });
  });
}

export async function processVideo({ filePath, mimeType, originalName }) {
  const meta = await probeVideoMetadata(filePath);
  const frameDir = path.join(path.dirname(filePath), `frames-${Date.now()}`);
  let framePaths = [];
  let videoAnalysis = '';

  try {
    if (geminiService.isConfigured()) {
      // Primary: Direct multimodal video analysis via Gemini API (understands both frames & audio)
      videoAnalysis =
        (await geminiService.analyzeUploadedFile({
          filePath,
          mimeType,
          prompt: `Analyze this video ("${originalName}") in full detail (both visual scenes and spoken audio):
1. VIDEO SUMMARY: High-level overview of what is shown and discussed.
2. SCENE & UI WALKTHROUGH: Describe key visual scenes, screens, diagrams, or demonstrations.
3. AUDIO TRANSCRIPTION & KEY MOMENTS: Transcribe speech and list important moments with [MM:SS - MM:SS] timestamps.
4. KEY TAKEAWAYS & FEATURES OBSERVED.`,
        })) || '';
    } else {
      // Extract real keyframes with FFmpeg so we never pretend a video was analyzed without real processing
      framePaths = await extractKeyframes(filePath, frameDir, 3);
      videoAnalysis =
        `[Video metadata & ${framePaths.length} keyframes extracted via FFmpeg (${meta.durationSeconds}s, ${meta.width || '?'}x${meta.height || '?'}). Configure GEMINI_API_KEY in backend/.env for full Gemini multimodal video scene & audio understanding.]`;
    }
  } finally {
    if (fs.existsSync(frameDir)) {
      try {
        fs.rmSync(frameDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  }

  const timestampRegex = /\[(\d{1,2}:\d{2}(?::\d{2})?)\s*-\s*(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.+)/g;
  const parsedMoments = [];
  let match;
  while ((match = timestampRegex.exec(videoAnalysis)) !== null) {
    parsedMoments.push({
      timestampStart: match[1],
      timestampEnd: match[2],
      content: match[3].trim(),
    });
  }

  let chunks;
  if (parsedMoments.length > 0) {
    chunks = parsedMoments.map((m, idx) => ({
      chunkIndex: idx,
      content: `[${m.timestampStart} - ${m.timestampEnd}] ${m.content}`,
      modality: 'video',
      timestampStart: m.timestampStart,
      timestampEnd: m.timestampEnd,
      metadata: { fileName: originalName, ...meta },
    }));
  } else {
    chunks = chunkText(videoAnalysis, 1400, 150).map((content, idx) => ({
      chunkIndex: idx,
      content,
      modality: 'video',
      metadata: { fileName: originalName, ...meta },
    }));
  }

  return {
    summary: videoAnalysis.slice(0, 700),
    metadata: { mimeType, ...meta },
    chunks,
  };
}
