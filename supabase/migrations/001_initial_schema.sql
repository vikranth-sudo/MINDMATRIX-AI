-- MINDMATRIX AI - Supabase PostgreSQL + pgvector Schema Migration
-- Run this in Supabase SQL Editor to initialize tables, indexes, RLS policies, and vector search RPC.

-- 1. Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- 2. Users table (Backend-managed JWT + bcrypt authentication)
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Profiles table
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL DEFAULT 'MindMatrix User',
    avatar_url TEXT,
    role TEXT NOT NULL DEFAULT 'member',
    preferences JSONB NOT NULL DEFAULT '{"theme": "dark"}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Files table
CREATE TABLE IF NOT EXISTS public.files (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_type TEXT NOT NULL CHECK (file_type IN ('document', 'image', 'audio', 'video', 'text')),
    storage_path TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    processing_status TEXT NOT NULL DEFAULT 'uploaded' CHECK (processing_status IN ('uploaded', 'queued', 'processing', 'completed', 'failed')),
    processing_progress INTEGER NOT NULL DEFAULT 0 CHECK (processing_progress >= 0 AND processing_progress <= 100),
    error_message TEXT,
    extracted_summary TEXT,
    extracted_metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Content Chunks table with pgvector embeddings (768 dims for gemini-embedding-001)
CREATE TABLE IF NOT EXISTS public.content_chunks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    file_id UUID NOT NULL REFERENCES public.files(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL DEFAULT 0,
    content TEXT NOT NULL,
    modality TEXT NOT NULL CHECK (modality IN ('document', 'image', 'audio', 'video', 'text')),
    page_number INTEGER,
    timestamp_start TEXT,
    timestamp_end TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    embedding vector(768),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Conversations table
CREATE TABLE IF NOT EXISTS public.conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'New Intelligence Session',
    selected_file_ids UUID[] DEFAULT ARRAY[]::UUID[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Messages table
CREATE TABLE IF NOT EXISTS public.messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    source_metadata JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. AI Reports table
CREATE TABLE IF NOT EXISTS public.ai_reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    report_type TEXT NOT NULL CHECK (report_type IN ('pdf_summary', 'project_report', 'meeting_summary', 'research_report', 'comparison_report', 'study_notes', 'action_items', 'presentation_outline')),
    content TEXT NOT NULL,
    source_file_ids UUID[] DEFAULT ARRAY[]::UUID[],
    source_metadata JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Activity & Search History Logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    action_type TEXT NOT NULL,
    description TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Indexes for performance
CREATE INDEX IF NOT EXISTS idx_files_user_id ON public.files(user_id);
CREATE INDEX IF NOT EXISTS idx_files_status ON public.files(processing_status);
CREATE INDEX IF NOT EXISTS idx_chunks_file_id ON public.content_chunks(file_id);
CREATE INDEX IF NOT EXISTS idx_chunks_user_id ON public.content_chunks(user_id);
CREATE INDEX IF NOT EXISTS idx_conversations_user_id ON public.conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON public.messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_reports_user_id ON public.ai_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_user_id ON public.activity_logs(user_id);

-- Vector similarity index (IVFFlat / HNSW)
CREATE INDEX IF NOT EXISTS idx_chunks_embedding ON public.content_chunks
USING hnsw (embedding vector_cosine_ops);

-- Full-text search index on content_chunks
CREATE INDEX IF NOT EXISTS idx_chunks_content_fts ON public.content_chunks
USING gin (to_tsvector('english', content));

-- 11. Row Level Security (RLS)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Policies (Note: Backend uses service_role key which bypasses RLS after verifying JWT ownership,
-- while direct Supabase client access is strictly scoped to auth.uid() = user_id)
CREATE POLICY "Users can view own record" ON public.users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users manage own profile" ON public.profiles FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users manage own files" ON public.files FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users manage own chunks" ON public.content_chunks FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users manage own conversations" ON public.conversations FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users manage own messages" ON public.messages FOR ALL USING (
    EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND c.user_id = auth.uid())
);
CREATE POLICY "Users manage own reports" ON public.ai_reports FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users view own activity" ON public.activity_logs FOR ALL USING (auth.uid() = user_id);

-- 12. Semantic Vector Search RPC Function
CREATE OR REPLACE FUNCTION public.match_content_chunks(
    query_embedding vector(768),
    match_threshold FLOAT,
    match_count INT,
    p_user_id UUID,
    p_file_ids UUID[] DEFAULT NULL,
    p_modalities TEXT[] DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    file_id UUID,
    file_name TEXT,
    file_type TEXT,
    chunk_index INTEGER,
    content TEXT,
    modality TEXT,
    page_number INTEGER,
    timestamp_start TEXT,
    timestamp_end TEXT,
    metadata JSONB,
    similarity FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    SELECT
        cc.id,
        cc.file_id,
        f.file_name,
        f.file_type,
        cc.chunk_index,
        cc.content,
        cc.modality,
        cc.page_number,
        cc.timestamp_start,
        cc.timestamp_end,
        cc.metadata,
        1 - (cc.embedding <=> query_embedding) AS similarity
    FROM public.content_chunks cc
    JOIN public.files f ON f.id = cc.file_id
    WHERE cc.user_id = p_user_id
      AND cc.embedding IS NOT NULL
      AND 1 - (cc.embedding <=> query_embedding) >= match_threshold
      AND (p_file_ids IS NULL OR cc.file_id = ANY(p_file_ids))
      AND (p_modalities IS NULL OR cc.modality = ANY(p_modalities))
    ORDER BY cc.embedding <=> query_embedding
    LIMIT match_count;
END;
$$;
