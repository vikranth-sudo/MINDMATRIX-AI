import { db } from '../models/db.js';
import { createConversationSchema, updateConversationSchema } from '../validators/schemas.js';
import { AppError } from '../middleware/errorHandler.js';

export async function listConversations(req, res, next) {
  try {
    const conversations = await db.listConversations(req.user.id);
    res.json({ success: true, data: conversations });
  } catch (err) {
    next(err);
  }
}

export async function createConversation(req, res, next) {
  try {
    const parsed = createConversationSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(', '),
      });
    }

    const conv = await db.createConversation({
      userId: req.user.id,
      title: parsed.data.title,
      selectedFileIds: parsed.data.selectedFileIds,
    });
    res.status(201).json({ success: true, data: conv });
  } catch (err) {
    next(err);
  }
}

export async function getConversation(req, res, next) {
  try {
    const conv = await db.getConversationById(req.params.id, req.user.id);
    if (!conv) throw new AppError('Conversation not found.', 404);
    res.json({ success: true, data: conv });
  } catch (err) {
    next(err);
  }
}

export async function updateConversation(req, res, next) {
  try {
    const parsed = updateConversationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(', '),
      });
    }

    const updated = await db.updateConversation(req.params.id, req.user.id, parsed.data);
    if (!updated) throw new AppError('Conversation not found.', 404);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteConversation(req, res, next) {
  try {
    const existing = await db.getConversationById(req.params.id, req.user.id);
    if (!existing) throw new AppError('Conversation not found.', 404);
    await db.deleteConversation(req.params.id, req.user.id);
    res.json({ success: true, message: 'Conversation deleted.' });
  } catch (err) {
    next(err);
  }
}
