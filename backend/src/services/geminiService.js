import { GoogleGenAI } from '@google/genai';
import fs from 'fs';
import { env, isGeminiConfigured } from '../config/env.js';

let aiClient = null;
function getClient() {
  if (!isGeminiConfigured()) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return aiClient;
}

function getModelFallbackList() {
  return [env.geminiModel, 'gemini-3.5-flash-lite', 'gemini-2.5-flash'].filter(
    (v, i, a) => v && a.indexOf(v) === i
  );
}

function isRetryableModelError(err) {
  const msg = err?.message || '';
  return (
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('404') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('NOT_FOUND')
  );
}

export const geminiService = {
  isConfigured: isGeminiConfigured,

  async generateText({ prompt, systemInstruction, temperature = 0.3 }) {
    const ai = getClient();
    if (!ai) {
      return {
        text: `[DEMO MODE - Configure GEMINI_API_KEY in backend/.env for live Gemini AI]\n\nLocal analysis summary based on your request:\n${prompt.slice(0, 600)}...`,
        isDemo: true,
      };
    }

    let lastErr;
    for (const model of getModelFallbackList()) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            ...(systemInstruction ? { systemInstruction } : {}),
            temperature,
          },
        });
        return { text: response.text || '', isDemo: false };
      } catch (err) {
        lastErr = err;
        if (!isRetryableModelError(err)) throw err;
      }
    }
    throw lastErr;
  },

  async *streamText({ prompt, systemInstruction, temperature = 0.3 }) {
    const ai = getClient();
    if (!ai) {
      const demoMsg =
        '[DEMO MODE - Configure GEMINI_API_KEY in backend/.env for live Gemini AI]\n\n' +
        'I retrieved your matching indexed chunks locally. Connect a valid Google Gemini API key to enable full cross-modal reasoning and synthesis.';
      for (const word of demoMsg.split(' ')) {
        yield word + ' ';
      }
      return;
    }

    let lastErr;
    for (const model of getModelFallbackList()) {
      try {
        const stream = await ai.models.generateContentStream({
          model,
          contents: prompt,
          config: {
            ...(systemInstruction ? { systemInstruction } : {}),
            temperature,
          },
        });

        for await (const chunk of stream) {
          if (chunk.text) {
            yield chunk.text;
          }
        }
        return;
      } catch (err) {
        lastErr = err;
        if (!isRetryableModelError(err)) throw err;
      }
    }
    throw lastErr;
  },

  async analyzeInlineFile({ filePath, mimeType, prompt, systemInstruction }) {
    const ai = getClient();
    if (!ai) return null;

    const buffer = fs.readFileSync(filePath);
    const base64Data = buffer.toString('base64');

    let lastErr;
    for (const model of getModelFallbackList()) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              inlineData: {
                data: base64Data,
                mimeType,
              },
            },
            prompt,
          ],
          config: systemInstruction ? { systemInstruction } : undefined,
        });
        return response.text || '';
      } catch (err) {
        lastErr = err;
        if (!isRetryableModelError(err)) throw err;
      }
    }
    throw lastErr;
  },

  async analyzeUploadedFile({ filePath, mimeType, prompt, systemInstruction }) {
    const ai = getClient();
    if (!ai) return null;

    const stats = fs.statSync(filePath);
    if (stats.size <= 15 * 1024 * 1024) {
      return this.analyzeInlineFile({ filePath, mimeType, prompt, systemInstruction });
    }

    const uploaded = await ai.files.upload({
      file: filePath,
      config: { mimeType },
    });

    try {
      let fileState = uploaded;
      let attempts = 0;
      while (fileState.state === 'PROCESSING' && attempts < 30) {
        await new Promise((r) => setTimeout(r, 2000));
        fileState = await ai.files.get({ name: uploaded.name });
        attempts++;
      }
      if (fileState.state === 'FAILED') {
        throw new Error('Gemini File API failed to process media file.');
      }

      let lastErr;
      for (const model of getModelFallbackList()) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: [fileState, prompt],
            config: systemInstruction ? { systemInstruction } : undefined,
          });
          return response.text || '';
        } catch (err) {
          lastErr = err;
          if (!isRetryableModelError(err)) throw err;
        }
      }
      throw lastErr;
    } finally {
      try {
        await ai.files.delete({ name: uploaded.name });
      } catch {
        // ignore cleanup error
      }
    }
  },

  async embedText(text) {
    const ai = getClient();
    if (!ai || !text || !text.trim()) return null;

    try {
      const response = await ai.models.embedContent({
        model: env.geminiEmbeddingModel,
        contents: text.slice(0, 8000),
        config: {
          outputDimensionality: 768,
        },
      });
      return response.embeddings?.[0]?.values || null;
    } catch (err) {
      console.warn('[Gemini Embedding Warning]:', err.message);
      return null;
    }
  },
};
