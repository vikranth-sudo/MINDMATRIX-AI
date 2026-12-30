import fs from 'fs';
import path from 'path';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import { geminiService } from './geminiService.js';
import { chunkText } from '../utils/chunker.js';

export async function processDocumentOrText({ filePath, mimeType, originalName }) {
  const ext = path.extname(originalName || filePath).toLowerCase();
  let rawText = '';
  let pageCount = 1;
  let isScanned = false;

  if (ext === '.pdf' || mimeType === 'application/pdf') {
    const dataBuffer = fs.readFileSync(filePath);
    const pdfData = await pdfParse(dataBuffer);
    rawText = (pdfData.text || '').trim();
    pageCount = pdfData.numpages || 1;

    // Scanned PDF detection: very little selectable text
    if (rawText.length < 50) {
      isScanned = true;
      if (geminiService.isConfigured()) {
        const ocrResult = await geminiService.analyzeUploadedFile({
          filePath,
          mimeType: 'application/pdf',
          prompt:
            'This appears to be a scanned PDF. Perform thorough OCR and extract all visible text, headings, tables (formatted as Markdown), dates, names, and page markers ([Page N]). Preserve accuracy.',
        });
        if (ocrResult) rawText = ocrResult;
      } else {
        rawText =
          '[Scanned PDF detected. Configure GEMINI_API_KEY in backend/.env to enable Gemini Multimodal OCR extraction.]';
      }
    }
  } else if (
    ext === '.docx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ path: filePath });
    rawText = (result.value || '').trim();
  } else {
    rawText = fs.readFileSync(filePath, 'utf-8').trim();
  }

  // Generate structured intelligence summary if Gemini is configured
  let summary = '';
  let structuredInsights = {
    isScanned,
    pageCount,
    wordCount: rawText ? rawText.split(/\s+/).length : 0,
  };

  if (geminiService.isConfigured() && rawText.length > 20) {
    const { text: aiAnalysis } = await geminiService.generateText({
      prompt: `Analyze the following document ("${originalName}") and provide:
1. Executive Summary
2. Key Takeaways (bullet points)
3. Important Entities (Dates, Names, Organizations)
4. Key Concepts & Topics
5. 3-5 Important Questions this document answers.

Document Content:
${rawText.slice(0, 28000)}`,
      temperature: 0.2,
    });
    summary = aiAnalysis;
  } else {
    summary = rawText.slice(0, 400) + (rawText.length > 400 ? '...' : '');
  }

  const textChunks = chunkText(rawText, 1400, 200);
  const chunks = textChunks.map((content, idx) => ({
    chunkIndex: idx,
    content,
    modality: ext === '.txt' || ext === '.md' || ext === '.csv' ? 'text' : 'document',
    pageNumber: pageCount > 1 ? Math.min(pageCount, Math.floor((idx / Math.max(1, textChunks.length)) * pageCount) + 1) : 1,
    metadata: { fileName: originalName, isScanned },
  }));

  return {
    summary,
    metadata: structuredInsights,
    chunks,
  };
}
