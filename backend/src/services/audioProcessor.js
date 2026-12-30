import { geminiService } from './geminiService.js';
import { chunkText } from '../utils/chunker.js';

export async function processAudio({ filePath, mimeType, originalName }) {
  let transcriptAndAnalysis = '';

  if (geminiService.isConfigured()) {
    transcriptAndAnalysis =
      (await geminiService.analyzeUploadedFile({
        filePath,
        mimeType,
        prompt: `Process this audio recording ("${originalName}") and output:
1. EXECUTIVE SUMMARY: Concise summary of the recording.
2. KEY TOPICS & DECISIONS: Bullet list of major topics discussed.
3. ACTION ITEMS: Any tasks, owners, or deadlines mentioned.
4. TIMESTAMPED TRANSCRIPT: Full transcript broken into segments with [MM:SS - MM:SS] timestamps at the start of each segment.`,
      })) || '';
  } else {
    transcriptAndAnalysis =
      `[Audio file "${originalName}" uploaded. Configure GEMINI_API_KEY in backend/.env to enable Gemini Multimodal Audio Transcription, Summarization, and Action Item Extraction.]`;
  }

  // Parse timestamped lines if present
  const timestampRegex = /\[(\d{1,2}:\d{2}(?::\d{2})?)\s*-\s*(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.+)/g;
  const parsedSegments = [];
  let match;
  while ((match = timestampRegex.exec(transcriptAndAnalysis)) !== null) {
    parsedSegments.push({
      timestampStart: match[1],
      timestampEnd: match[2],
      content: match[3].trim(),
    });
  }

  let chunks;
  if (parsedSegments.length > 0) {
    chunks = parsedSegments.map((seg, idx) => ({
      chunkIndex: idx,
      content: `[${seg.timestampStart} - ${seg.timestampEnd}] ${seg.content}`,
      modality: 'audio',
      timestampStart: seg.timestampStart,
      timestampEnd: seg.timestampEnd,
      metadata: { fileName: originalName },
    }));
  } else {
    chunks = chunkText(transcriptAndAnalysis, 1400, 150).map((content, idx) => ({
      chunkIndex: idx,
      content,
      modality: 'audio',
      metadata: { fileName: originalName },
    }));
  }

  return {
    summary: transcriptAndAnalysis.slice(0, 700),
    metadata: { mimeType, segmentCount: parsedSegments.length },
    chunks,
  };
}
