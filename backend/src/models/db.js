import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { supabase } from '../config/supabase.js';
import { env, isSupabaseConfigured } from '../config/env.js';

const dataDir = path.resolve('data');
const uploadsDir = path.resolve('uploads');
const localDbPath = path.join(dataDir, 'local-db.json');

function ensureLocalDirs() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
}

function readLocalDb() {
  ensureLocalDirs();
  if (!fs.existsSync(localDbPath)) {
    const initial = {
      users: [],
      profiles: [],
      refresh_tokens: [],
      files: [],
      content_chunks: [],
      conversations: [],
      messages: [],
      ai_reports: [],
      activity_logs: [],
    };
    fs.writeFileSync(localDbPath, JSON.stringify(initial, null, 2));
    return initial;
  }
  return JSON.parse(fs.readFileSync(localDbPath, 'utf-8'));
}

function writeLocalDb(data) {
  ensureLocalDirs();
  fs.writeFileSync(localDbPath, JSON.stringify(data, null, 2));
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export const db = {
  isSupabase: isSupabaseConfigured,

  // --- USERS & PROFILES ---
  async findUserByEmail(email) {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase.from('users').select('*').eq('email', email).maybeSingle();
      if (error) throw error;
      return data;
    }
    const store = readLocalDb();
    return store.users.find((u) => u.email === email) || null;
  },

  async findUserById(id) {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase.from('users').select('id, email, created_at').eq('id', id).maybeSingle();
      if (error) throw error;
      return data;
    }
    const store = readLocalDb();
    const u = store.users.find((x) => x.id === id);
    return u ? { id: u.id, email: u.email, created_at: u.created_at } : null;
  },

  async createUser({ email, passwordHash, fullName }) {
    const userId = uuidv4();
    const now = new Date().toISOString();
    if (isSupabaseConfigured()) {
      const { data: user, error: uErr } = await supabase
        .from('users')
        .insert({ id: userId, email, password_hash: passwordHash, created_at: now })
        .select('id, email, created_at')
        .single();
      if (uErr) throw uErr;

      const { data: profile, error: pErr } = await supabase
        .from('profiles')
        .insert({ id: uuidv4(), user_id: userId, full_name: fullName, updated_at: now })
        .select('*')
        .single();
      if (pErr) throw pErr;

      return { user, profile };
    }

    const store = readLocalDb();
    const user = { id: userId, email, password_hash: passwordHash, created_at: now };
    const profile = {
      id: uuidv4(),
      user_id: userId,
      full_name: fullName,
      avatar_url: null,
      role: 'member',
      preferences: { theme: 'dark' },
      updated_at: now,
    };
    store.users.push(user);
    store.profiles.push(profile);
    writeLocalDb(store);
    return { user: { id: user.id, email: user.email, created_at: user.created_at }, profile };
  },

  async updateUserPasswordHash(userId, passwordHash) {
    if (isSupabaseConfigured()) {
      const { error } = await supabase.from('users').update({ password_hash: passwordHash }).eq('id', userId);
      if (error) throw error;
      return;
    }
    const store = readLocalDb();
    const u = store.users.find((x) => x.id === userId);
    if (u) {
      u.password_hash = passwordHash;
      writeLocalDb(store);
    }
  },

  async updateUserMfa(userId, { mfaEnabled, mfaSecret, mfaRecoveryHashes }) {
    const payload = {};
    if (mfaEnabled !== undefined) payload.mfa_enabled = mfaEnabled;
    if (mfaSecret !== undefined) payload.mfa_secret = mfaSecret;
    if (mfaRecoveryHashes !== undefined) payload.mfa_recovery_hashes = mfaRecoveryHashes;

    if (isSupabaseConfigured()) {
      const { error } = await supabase.from('users').update(payload).eq('id', userId);
      if (error) throw error;
      return;
    }
    const store = readLocalDb();
    const u = store.users.find((x) => x.id === userId);
    if (u) {
      Object.assign(u, payload);
      writeLocalDb(store);
    }
  },

  async saveRefreshToken({ id, userId, tokenHash, expiresAt }) {
    const row = {
      id,
      user_id: userId,
      token_hash: tokenHash,
      revoked: false,
      expires_at: expiresAt,
      created_at: new Date().toISOString(),
    };
    if (isSupabaseConfigured()) {
      const { error } = await supabase.from('refresh_tokens').insert(row);
      if (error) throw error;
      return row;
    }
    const store = readLocalDb();
    store.refresh_tokens = store.refresh_tokens || [];
    store.refresh_tokens.push(row);
    writeLocalDb(store);
    return row;
  },

  async findRefreshToken(tokenId) {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase.from('refresh_tokens').select('*').eq('id', tokenId).maybeSingle();
      if (error) throw error;
      return data;
    }
    const store = readLocalDb();
    return (store.refresh_tokens || []).find((t) => t.id === tokenId) || null;
  },

  async revokeRefreshToken(tokenId) {
    if (isSupabaseConfigured()) {
      await supabase.from('refresh_tokens').update({ revoked: true }).eq('id', tokenId);
      return;
    }
    const store = readLocalDb();
    const t = (store.refresh_tokens || []).find((x) => x.id === tokenId);
    if (t) {
      t.revoked = true;
      writeLocalDb(store);
    }
  },

  async revokeAllUserRefreshTokens(userId) {
    if (isSupabaseConfigured()) {
      await supabase.from('refresh_tokens').update({ revoked: true }).eq('user_id', userId);
      return;
    }
    const store = readLocalDb();
    for (const t of store.refresh_tokens || []) {
      if (t.user_id === userId) t.revoked = true;
    }
    writeLocalDb(store);
  },

  async getProfile(userId) {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data;
    }
    const store = readLocalDb();
    return store.profiles.find((p) => p.user_id === userId) || null;
  },

  async updateProfile(userId, updates) {
    const payload = { updated_at: new Date().toISOString() };
    if (updates.fullName !== undefined) payload.full_name = updates.fullName;
    if (updates.avatarUrl !== undefined) payload.avatar_url = updates.avatarUrl;
    if (updates.preferences !== undefined) payload.preferences = updates.preferences;

    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('profiles')
        .update(payload)
        .eq('user_id', userId)
        .select('*')
        .single();
      if (error) throw error;
      return data;
    }

    const store = readLocalDb();
    const idx = store.profiles.findIndex((p) => p.user_id === userId);
    if (idx === -1) return null;
    store.profiles[idx] = { ...store.profiles[idx], ...payload };
    writeLocalDb(store);
    return store.profiles[idx];
  },

  // --- STORAGE ---
  async uploadFileToStorage(localFilePath, storagePath, mimeType) {
    const buffer = fs.readFileSync(localFilePath);
    if (isSupabaseConfigured()) {
      const { error } = await supabase.storage
        .from(env.supabaseStorageBucket)
        .upload(storagePath, buffer, { contentType: mimeType, upsert: false });
      if (error) throw error;
      return storagePath;
    }
    ensureLocalDirs();
    const dest = path.join(uploadsDir, storagePath.replace(/\//g, '_'));
    fs.writeFileSync(dest, buffer);
    return dest;
  },

  async deleteFileFromStorage(storagePath) {
    if (isSupabaseConfigured()) {
      await supabase.storage.from(env.supabaseStorageBucket).remove([storagePath]);
      return;
    }
    if (storagePath && fs.existsSync(storagePath)) {
      fs.unlinkSync(storagePath);
    }
  },

  async getFilePublicOrSignedUrl(storagePath) {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase.storage
        .from(env.supabaseStorageBucket)
        .createSignedUrl(storagePath, 3600);
      if (error) return null;
      return data?.signedUrl || null;
    }
    const baseName = path.basename(storagePath);
    return `/uploads/${baseName}`;
  },

  async downloadFileFromStorage(storagePath) {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase.storage
        .from(env.supabaseStorageBucket)
        .download(storagePath);
      if (error) throw error;
      const arrayBuf = await data.arrayBuffer();
      return Buffer.from(arrayBuf);
    }
    if (storagePath && fs.existsSync(storagePath)) {
      return fs.readFileSync(storagePath);
    }
    throw new Error('File not found in storage.');
  },

  // --- FILES ---
  async createFileRecord(record) {
    const id = record.id || uuidv4();
    const now = new Date().toISOString();
    const row = {
      id,
      user_id: record.userId,
      file_name: record.fileName,
      original_name: record.originalName,
      mime_type: record.mimeType,
      file_type: record.fileType,
      storage_path: record.storagePath,
      file_size: record.fileSize,
      processing_status: record.processingStatus || 'uploaded',
      processing_progress: record.processingProgress || 0,
      error_message: null,
      extracted_summary: null,
      extracted_metadata: record.extractedMetadata || {},
      created_at: now,
      updated_at: now,
    };

    if (isSupabaseConfigured()) {
      const { data, error } = await supabase.from('files').insert(row).select('*').single();
      if (error) throw error;
      return data;
    }

    const store = readLocalDb();
    store.files.push(row);
    writeLocalDb(store);
    return row;
  },

  async updateFileRecord(fileId, userId, updates) {
    const payload = { ...updates, updated_at: new Date().toISOString() };
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('files')
        .update(payload)
        .eq('id', fileId)
        .eq('user_id', userId)
        .select('*')
        .single();
      if (error) throw error;
      return data;
    }

    const store = readLocalDb();
    const idx = store.files.findIndex((f) => f.id === fileId && f.user_id === userId);
    if (idx === -1) return null;
    store.files[idx] = { ...store.files[idx], ...payload };
    writeLocalDb(store);
    return store.files[idx];
  },

  async listFiles(userId, { search, fileType } = {}) {
    if (isSupabaseConfigured()) {
      let query = supabase
        .from('files')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (fileType && fileType !== 'all') query = query.eq('file_type', fileType);
      if (search) query = query.ilike('file_name', `%${search}%`);
      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    }

    const store = readLocalDb();
    return store.files
      .filter((f) => f.user_id === userId)
      .filter((f) => (!fileType || fileType === 'all' ? true : f.file_type === fileType))
      .filter((f) => (!search ? true : f.file_name.toLowerCase().includes(search.toLowerCase())))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  async getFileById(fileId, userId) {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('files')
        .select('*')
        .eq('id', fileId)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data;
    }
    const store = readLocalDb();
    return store.files.find((f) => f.id === fileId && f.user_id === userId) || null;
  },

  async deleteFile(fileId, userId) {
    if (isSupabaseConfigured()) {
      const { error } = await supabase.from('files').delete().eq('id', fileId).eq('user_id', userId);
      if (error) throw error;
      return true;
    }
    const store = readLocalDb();
    store.files = store.files.filter((f) => !(f.id === fileId && f.user_id === userId));
    store.content_chunks = store.content_chunks.filter((c) => !(c.file_id === fileId && c.user_id === userId));
    writeLocalDb(store);
    return true;
  },

  // --- CONTENT CHUNKS ---
  async insertContentChunks(chunks) {
    if (!chunks.length) return [];
    const rows = chunks.map((c, idx) => ({
      id: c.id || uuidv4(),
      file_id: c.fileId,
      user_id: c.userId,
      chunk_index: c.chunkIndex ?? idx,
      content: c.content,
      modality: c.modality,
      page_number: c.pageNumber ?? null,
      timestamp_start: c.timestampStart ?? null,
      timestamp_end: c.timestampEnd ?? null,
      metadata: c.metadata || {},
      embedding: c.embedding || null,
      created_at: new Date().toISOString(),
    }));

    if (isSupabaseConfigured()) {
      const { data, error } = await supabase.from('content_chunks').insert(rows).select('*');
      if (error) throw error;
      return data;
    }

    const store = readLocalDb();
    store.content_chunks.push(...rows);
    writeLocalDb(store);
    return rows;
  },

  async getChunksByFileIds(userId, fileIds) {
    if (!fileIds || fileIds.length === 0) return [];
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('content_chunks')
        .select('id, file_id, chunk_index, content, modality, page_number, timestamp_start, timestamp_end, metadata')
        .eq('user_id', userId)
        .in('file_id', fileIds)
        .order('chunk_index', { ascending: true });
      if (error) throw error;
      return data || [];
    }

    const store = readLocalDb();
    return store.content_chunks
      .filter((c) => c.user_id === userId && fileIds.includes(c.file_id))
      .sort((a, b) => a.chunk_index - b.chunk_index);
  },

  async searchContentChunks({ userId, queryText, queryEmbedding, modalities, fileIds, limit = 15 }) {
    if (isSupabaseConfigured() && queryEmbedding) {
      const { data, error } = await supabase.rpc('match_content_chunks', {
        query_embedding: queryEmbedding,
        match_threshold: 0.25,
        match_count: limit,
        p_user_id: userId,
        p_file_ids: fileIds?.length ? fileIds : null,
        p_modalities: modalities?.length ? modalities : null,
      });
      if (!error && data && data.length > 0) return data;
    }

    if (isSupabaseConfigured()) {
      let q = supabase
        .from('content_chunks')
        .select('id, file_id, chunk_index, content, modality, page_number, timestamp_start, timestamp_end, metadata, files!inner(file_name, file_type)')
        .eq('user_id', userId)
        .ilike('content', `%${queryText}%`)
        .limit(limit);
      if (fileIds?.length) q = q.in('file_id', fileIds);
      if (modalities?.length) q = q.in('modality', modalities);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []).map((row) => ({
        ...row,
        file_name: row.files?.file_name,
        file_type: row.files?.file_type,
        similarity: 0.75,
      }));
    }

    const store = readLocalDb();
    const fileMap = new Map(store.files.filter((f) => f.user_id === userId).map((f) => [f.id, f]));
    const terms = queryText
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 1);

    const candidates = store.content_chunks
      .filter((c) => c.user_id === userId)
      .filter((c) => (!fileIds?.length ? true : fileIds.includes(c.file_id)))
      .filter((c) => (!modalities?.length ? true : modalities.includes(c.modality)));

    const scored = candidates.map((c) => {
      const f = fileMap.get(c.file_id);
      let score = 0;
      if (queryEmbedding && c.embedding) {
        score = cosineSimilarity(queryEmbedding, c.embedding);
      } else {
        const lower = c.content.toLowerCase();
        const matches = terms.filter((t) => lower.includes(t)).length;
        score = terms.length > 0 ? matches / terms.length : 0;
        if (lower.includes(queryText.toLowerCase())) score = Math.min(1, score + 0.35);
      }
      return {
        ...c,
        file_name: f?.file_name || 'Unknown File',
        file_type: f?.file_type || c.modality,
        similarity: Number(score.toFixed(4)),
      };
    });

    return scored
      .filter((item) => item.similarity > 0.05)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, limit);
  },

  // --- CONVERSATIONS & MESSAGES ---
  async listConversations(userId) {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('conversations')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return data || [];
    }
    const store = readLocalDb();
    return store.conversations
      .filter((c) => c.user_id === userId)
      .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  },

  async createConversation({ userId, title, selectedFileIds = [] }) {
    const now = new Date().toISOString();
    const row = {
      id: uuidv4(),
      user_id: userId,
      title: title || 'New Intelligence Session',
      selected_file_ids: selectedFileIds,
      created_at: now,
      updated_at: now,
    };
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase.from('conversations').insert(row).select('*').single();
      if (error) throw error;
      return data;
    }
    const store = readLocalDb();
    store.conversations.push(row);
    writeLocalDb(store);
    return row;
  },

  async getConversationById(conversationId, userId) {
    if (isSupabaseConfigured()) {
      const { data: conv, error: cErr } = await supabase
        .from('conversations')
        .select('*')
        .eq('id', conversationId)
        .eq('user_id', userId)
        .maybeSingle();
      if (cErr) throw cErr;
      if (!conv) return null;

      const { data: msgs, error: mErr } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true });
      if (mErr) throw mErr;
      return { ...conv, messages: msgs || [] };
    }

    const store = readLocalDb();
    const conv = store.conversations.find((c) => c.id === conversationId && c.user_id === userId);
    if (!conv) return null;
    const messages = store.messages
      .filter((m) => m.conversation_id === conversationId)
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    return { ...conv, messages };
  },

  async updateConversation(conversationId, userId, updates) {
    const payload = { updated_at: new Date().toISOString() };
    if (updates.title !== undefined) payload.title = updates.title;
    if (updates.selectedFileIds !== undefined) payload.selected_file_ids = updates.selectedFileIds;

    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('conversations')
        .update(payload)
        .eq('id', conversationId)
        .eq('user_id', userId)
        .select('*')
        .single();
      if (error) throw error;
      return data;
    }

    const store = readLocalDb();
    const idx = store.conversations.findIndex((c) => c.id === conversationId && c.user_id === userId);
    if (idx === -1) return null;
    store.conversations[idx] = { ...store.conversations[idx], ...payload };
    writeLocalDb(store);
    return store.conversations[idx];
  },

  async deleteConversation(conversationId, userId) {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('conversations')
        .delete()
        .eq('id', conversationId)
        .eq('user_id', userId);
      if (error) throw error;
      return true;
    }
    const store = readLocalDb();
    store.conversations = store.conversations.filter((c) => !(c.id === conversationId && c.user_id === userId));
    store.messages = store.messages.filter((m) => m.conversation_id !== conversationId);
    writeLocalDb(store);
    return true;
  },

  async addMessage({ conversationId, role, content, sourceMetadata = [] }) {
    const now = new Date().toISOString();
    const row = {
      id: uuidv4(),
      conversation_id: conversationId,
      role,
      content,
      source_metadata: sourceMetadata,
      created_at: now,
    };

    if (isSupabaseConfigured()) {
      const { data, error } = await supabase.from('messages').insert(row).select('*').single();
      if (error) throw error;
      await supabase.from('conversations').update({ updated_at: now }).eq('id', conversationId);
      return data;
    }

    const store = readLocalDb();
    store.messages.push(row);
    const convIdx = store.conversations.findIndex((c) => c.id === conversationId);
    if (convIdx !== -1) store.conversations[convIdx].updated_at = now;
    writeLocalDb(store);
    return row;
  },

  // --- REPORTS ---
  async createReport({ userId, title, reportType, content, sourceFileIds = [], sourceMetadata = [] }) {
    const now = new Date().toISOString();
    const row = {
      id: uuidv4(),
      user_id: userId,
      title,
      report_type: reportType,
      content,
      source_file_ids: sourceFileIds,
      source_metadata: sourceMetadata,
      created_at: now,
      updated_at: now,
    };
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase.from('ai_reports').insert(row).select('*').single();
      if (error) throw error;
      return data;
    }
    const store = readLocalDb();
    store.ai_reports.push(row);
    writeLocalDb(store);
    return row;
  },

  async listReports(userId) {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('ai_reports')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    }
    const store = readLocalDb();
    return store.ai_reports
      .filter((r) => r.user_id === userId)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  async getReportById(reportId, userId) {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('ai_reports')
        .select('*')
        .eq('id', reportId)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data;
    }
    const store = readLocalDb();
    return store.ai_reports.find((r) => r.id === reportId && r.user_id === userId) || null;
  },

  async updateReport(reportId, userId, updates) {
    const payload = { ...updates, updated_at: new Date().toISOString() };
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('ai_reports')
        .update(payload)
        .eq('id', reportId)
        .eq('user_id', userId)
        .select('*')
        .single();
      if (error) throw error;
      return data;
    }
    const store = readLocalDb();
    const idx = store.ai_reports.findIndex((r) => r.id === reportId && r.user_id === userId);
    if (idx === -1) return null;
    store.ai_reports[idx] = { ...store.ai_reports[idx], ...payload };
    writeLocalDb(store);
    return store.ai_reports[idx];
  },

  async deleteReport(reportId, userId) {
    if (isSupabaseConfigured()) {
      const { error } = await supabase.from('ai_reports').delete().eq('id', reportId).eq('user_id', userId);
      if (error) throw error;
      return true;
    }
    const store = readLocalDb();
    store.ai_reports = store.ai_reports.filter((r) => !(r.id === reportId && r.user_id === userId));
    writeLocalDb(store);
    return true;
  },

  // --- ACTIVITY LOGS ---
  async logActivity(userId, actionType, description, metadata = {}) {
    const row = {
      id: uuidv4(),
      user_id: userId,
      action_type: actionType,
      description,
      metadata,
      created_at: new Date().toISOString(),
    };
    if (isSupabaseConfigured()) {
      await supabase.from('activity_logs').insert(row);
      return row;
    }
    const store = readLocalDb();
    store.activity_logs.unshift(row);
    store.activity_logs = store.activity_logs.slice(0, 500);
    writeLocalDb(store);
    return row;
  },

  async listActivity(userId, limit = 25) {
    if (isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('activity_logs')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data || [];
    }
    const store = readLocalDb();
    return store.activity_logs.filter((a) => a.user_id === userId).slice(0, limit);
  },
};
