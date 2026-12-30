import Tesseract from 'tesseract.js';
import { geminiService } from './geminiService.js';
import { chunkText } from '../utils/chunker.js';

export async function processImage({ filePath, mimeType, originalName }) {
  let analysisText = '';
  let ocrText = '';

  if (geminiService.isConfigured()) {
    analysisText =
      (await geminiService.analyzeUploadedFile({
        filePath,
        mimeType,
        prompt: `Analyze this image ("${originalName}") thoroughly across all applicable dimensions:
1. Detailed Visual Description (objects, scene, layout, colors, UI elements)
2. Extracted Text (OCR - transcribe all visible text verbatim)
3. Diagram / Architecture / Chart Interpretation (if applicable: explain components, data flows, metrics, axes, trends)
4. Key Insights & Context`,
      })) || '';
  }

  // Always run local Tesseract OCR as supplement or fallback when Gemini is not configured
  if (!analysisText || !geminiService.isConfigured()) {
    try {
      const { data } = await Tesseract.recognize(filePath, 'eng');
      ocrText = (data?.text || '').trim();
    } catch (err) {
      console.warn('[Tesseract OCR Warning]:', err.message);
    }

    if (!analysisText) {
      analysisText = ocrText
        ? `[Local OCR Extraction - Configure GEMINI_API_KEY for full Gemini Vision scene & diagram analysis]\n\nExtracted Text:\n${ocrText}`
        : '[Image uploaded. No embedded text detected by local OCR. Configure GEMINI_API_KEY for Gemini Vision analysis.]';
    }
  }

  const combined = ocrText && !analysisText.includes(ocrText)
    ? `${analysisText}\n\n[Additional OCR Text]\n${ocrText}`
    : analysisText;

  const textChunks = chunkText(combined, 1400, 150);
  const chunks = textChunks.map((content, idx) => ({
    chunkIndex: idx,
    content,
    modality: 'image',
    metadata: { fileName: originalName, hasOcr: Boolean(ocrText) },
  }));

  return {
    summary: combined.slice(0, 600),
    metadata: { mimeType, hasOcr: Boolean(ocrText) },
    chunks,
  };
}
