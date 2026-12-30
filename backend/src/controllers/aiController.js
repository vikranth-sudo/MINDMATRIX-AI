import { db } from '../models/db.js';
import { geminiService } from '../services/geminiService.js';
import {
  chatSchema,
  summarizeSchema,
  analyzeSchema,
  extractSchema,
  searchSchema,
} from '../validators/schemas.js';
import { AppError } from '../middleware/errorHandler.js';

const CROSS_MODAL_SYSTEM_PROMPT = `You are MINDMATRIX AI, a unified multimodal knowledge intelligence assistant.
You synthesize information across documents (PDF, DOCX, TXT), images (diagrams, screenshots, charts, OCR), audio transcripts, and video analyses.

STRICT EPISTEMIC & CITATION RULES:
1. Only cite sources that actually appear in the provided CONTEXT CHUNKS. Never invent filenames, page numbers, or timestamps.
2. Structure your response clearly with these sections when answering analytical or cross-modal questions:
   - **Directly Supported Findings**: Facts explicitly grounded in the provided sources, with inline citations like [Source: filename | Page X] or [Source: filename | Timestamp MM:SS-MM:SS].
   - **Cross-Modal Synthesis & AI Interpretation**: Connections, comparisons, inconsistencies, or inferences drawn across the modalities.
   - **Unverified / Missing Information**: Anything the user asked about that cannot be verified from the available sources.
3. If the user's question is simple/conversational, respond concisely while still citing any referenced sources accurately.`;

async function gatherContextForUser({ userId, query, fileIds = [] }) {
  let chunks = [];
  if (fileIds.length > 0) {
    const selectedChunks = await db.getChunksByFileIds(userId, fileIds);
    const files = await db.listFiles(userId);
    const fileMap = new Map(files.map((f) => [f.id, f]));
    chunks = selectedChunks.map((c) => ({
      ...c,
      file_name: fileMap.get(c.file_id)?.file_name || 'Unknown File',
      file_type: fileMap.get(c.file_id)?.file_type || c.modality,
      similarity: 1.0,
    }));
  } else {
    const queryEmbedding = await geminiService.embedText(query);
    chunks = await db.searchContentChunks({
      userId,
      queryText: query,
      queryEmbedding,
      limit: 12,
    });
  }

  // Build deduplicated source metadata
  const sourceMetadata = chunks.slice(0, 15).map((c) => ({
    fileId: c.file_id,
    fileName: c.file_name,
    modality: c.modality,
    pageNumber: c.page_number,
    timestampStart: c.timestamp_start,
    timestampEnd: c.timestamp_end,
    excerpt: c.content.slice(0, 220),
    similarity: c.similarity,
  }));

  const contextBlock =
    chunks.length > 0
      ? chunks
          .slice(0, 18)
          .map((c, idx) => {
            const loc = c.page_number
              ? `Page ${c.page_number}`
              : c.timestamp_start
                ? `Timestamp ${c.timestamp_start}${c.timestamp_end ? `-${c.timestamp_end}` : ''}`
                : `Chunk ${c.chunk_index + 1}`;
            return `[#${idx + 1} | Source: ${c.file_name} | Modality: ${c.modality} | ${loc}]\n${c.content}`;
          })
          .join('\n\n---\n\n')
      : 'No matching indexed file chunks were found for this user.';

  return { chunks, sourceMetadata, contextBlock };
}

export async function chat(req, res, next) {
  try {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(', '),
      });
    }

    const { conversationId, message, fileIds, stream } = parsed.data;
    let conv;

    if (conversationId) {
      conv = await db.getConversationById(conversationId, req.user.id);
      if (!conv) throw new AppError('Conversation not found.', 404);
    } else {
      const title = message.length > 55 ? message.slice(0, 52) + '...' : message;
      conv = await db.createConversation({
        userId: req.user.id,
        title,
        selectedFileIds: fileIds,
      });
      conv.messages = [];
    }

    await db.addMessage({
      conversationId: conv.id,
      role: 'user',
      content: message,
      sourceMetadata: [],
    });

    const effectiveFileIds = fileIds.length > 0 ? fileIds : conv.selected_file_ids || [];
    const { sourceMetadata, contextBlock } = await gatherContextForUser({
      userId: req.user.id,
      query: message,
      fileIds: effectiveFileIds,
    });

    const historyText = (conv.messages || [])
      .slice(-6)
      .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
      .join('\n');

    const fullPrompt = `CONVERSATION HISTORY:
${historyText || 'None'}

CONTEXT CHUNKS FROM USER LIBRARY:
${contextBlock}

USER QUESTION:
${message}`;

    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      res.write(`data: ${JSON.stringify({ type: 'meta', conversationId: conv.id, sources: sourceMetadata })}\n\n`);

      let fullReply = '';
      try {
        for await (const delta of geminiService.streamText({
          prompt: fullPrompt,
          systemInstruction: CROSS_MODAL_SYSTEM_PROMPT,
        })) {
          fullReply += delta;
          res.write(`data: ${JSON.stringify({ type: 'delta', text: delta })}\n\n`);
        }

        const savedMsg = await db.addMessage({
          conversationId: conv.id,
          role: 'assistant',
          content: fullReply,
          sourceMetadata,
        });

        await db.logActivity(req.user.id, 'ai_chat', `Cross-modal chat query in "${conv.title}"`);
        res.write(`data: ${JSON.stringify({ type: 'done', message: savedMsg })}\n\n`);
      } catch (streamErr) {
        const errText = `AI service temporarily unavailable: ${streamErr.message}`;
        res.write(`data: ${JSON.stringify({ type: 'delta', text: errText })}\n\n`);
        const savedErr = await db.addMessage({
          conversationId: conv.id,
          role: 'assistant',
          content: errText,
          sourceMetadata,
        });
        res.write(`data: ${JSON.stringify({ type: 'done', message: savedErr })}\n\n`);
      }
      return res.end();
    }

    const { text: reply, isDemo } = await geminiService.generateText({
      prompt: fullPrompt,
      systemInstruction: CROSS_MODAL_SYSTEM_PROMPT,
    });

    const savedMsg = await db.addMessage({
      conversationId: conv.id,
      role: 'assistant',
      content: reply,
      sourceMetadata,
    });

    await db.logActivity(req.user.id, 'ai_chat', `Cross-modal chat query in "${conv.title}"`);

    res.json({
      success: true,
      data: {
        conversationId: conv.id,
        message: savedMsg,
        sources: sourceMetadata,
        isDemo,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function summarize(req, res, next) {
  try {
    const parsed = summarizeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(', '),
      });
    }

    const { fileId, text, style } = parsed.data;
    let sourceText = text || '';
    let fileName = 'Provided Text';

    if (fileId) {
      const file = await db.getFileById(fileId, req.user.id);
      if (!file) throw new AppError('File not found.', 404);
      fileName = file.file_name;
      const chunks = await db.getChunksByFileIds(req.user.id, [fileId]);
      sourceText = chunks.map((c) => c.content).join('\n\n') || file.extracted_summary || '';
    }

    if (!sourceText.trim()) {
      throw new AppError('No extracted content available to summarize.', 400);
    }

    const { text: summary, isDemo } = await geminiService.generateText({
      prompt: `Produce a ${style} summary of "${fileName}". Include key points and takeaways.\n\nContent:\n${sourceText.slice(0, 30000)}`,
      temperature: 0.2,
    });

    await db.logActivity(req.user.id, 'ai_summarize', `Summarized ${fileName} (${style})`);
    res.json({ success: true, data: { fileName, style, summary, isDemo } });
  } catch (err) {
    next(err);
  }
}

export async function analyze(req, res, next) {
  try {
    const parsed = analyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(', '),
      });
    }

    const { fileIds, prompt } = parsed.data;
    const { sourceMetadata, contextBlock } = await gatherContextForUser({
      userId: req.user.id,
      query: prompt,
      fileIds,
    });

    if (sourceMetadata.length === 0) {
      throw new AppError('No processed content found for the selected files.', 400);
    }

    const { text: analysis, isDemo } = await geminiService.generateText({
      prompt: `MULTIMODAL SOURCES:\n${contextBlock}\n\nANALYSIS TASK:\n${prompt}`,
      systemInstruction: CROSS_MODAL_SYSTEM_PROMPT,
      temperature: 0.25,
    });

    await db.logActivity(req.user.id, 'ai_analyze', `Analyzed ${fileIds.length} source(s)`);
    res.json({ success: true, data: { analysis, sources: sourceMetadata, isDemo } });
  } catch (err) {
    next(err);
  }
}

export async function extract(req, res, next) {
  try {
    const parsed = extractSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(', '),
      });
    }

    const { fileId, text, extractType } = parsed.data;
    let sourceText = text || '';
    let label = 'Provided Text';

    if (fileId) {
      const file = await db.getFileById(fileId, req.user.id);
      if (!file) throw new AppError('File not found.', 404);
      label = file.file_name;
      const chunks = await db.getChunksByFileIds(req.user.id, [fileId]);
      sourceText = chunks.map((c) => c.content).join('\n\n') || file.extracted_summary || '';
    }

    const { text: extracted, isDemo } = await geminiService.generateText({
      prompt: `Extract structured "${extractType}" (entities, keywords, dates, names, topics, action items) from "${label}". Return clean Markdown sections.\n\nContent:\n${sourceText.slice(0, 28000)}`,
      temperature: 0.15,
    });

    await db.logActivity(req.user.id, 'ai_extract', `Extracted ${extractType} from ${label}`);
    res.json({ success: true, data: { label, extractType, extracted, isDemo } });
  } catch (err) {
    next(err);
  }
}

export async function semanticSearch(req, res, next) {
  try {
    const parsed = searchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(', '),
      });
    }

    const { query, modalities, fileIds, limit } = parsed.data;
    const queryEmbedding = await geminiService.embedText(query);

    const results = await db.searchContentChunks({
      userId: req.user.id,
      queryText: query,
      queryEmbedding,
      modalities,
      fileIds,
      limit,
    });

    await db.logActivity(req.user.id, 'ai_search', `Searched: "${query}" (${results.length} matches)`);

    res.json({
      success: true,
      data: {
        query,
        total: results.length,
        searchMode: queryEmbedding ? 'semantic_vector' : 'keyword_fallback',
        results,
      },
    });
  } catch (err) {
    next(err);
  }
}
