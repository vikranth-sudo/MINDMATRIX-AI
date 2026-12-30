-- MINDMATRIX AI - Security Hardening Migration (002)
-- Adds MFA columns, refresh_tokens table, explicit CRUD RLS policies, and Storage RLS.

-- 1. MFA columns on users
ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS mfa_secret TEXT,
    ADD COLUMN IF NOT EXISTS mfa_recovery_hashes TEXT[] DEFAULT ARRAY[]::TEXT[];

-- 2. Refresh Tokens table (for rotation & reuse detection)
CREATE TABLE IF NOT EXISTS public.refresh_tokens (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON public.refresh_tokens(user_id);

ALTER TABLE public.refresh_tokens ENABLE ROW LEVEL SECURITY;

-- 3. Explicit RLS Policies (SELECT, INSERT, UPDATE, DELETE)
CREATE POLICY "Users manage own refresh tokens" ON public.refresh_tokens
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 3. Create private 'nexus-uploads' bucket & explicit Storage RLS policies
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
        INSERT INTO storage.buckets (id, name, public)
        VALUES ('nexus-uploads', 'nexus-uploads', false)
        ON CONFLICT (id) DO NOTHING;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'objects') THEN
        DROP POLICY IF EXISTS "Users can upload own files" ON storage.objects;
        CREATE POLICY "Users can upload own files" ON storage.objects
            FOR INSERT WITH CHECK (
                bucket_id = 'nexus-uploads'
                AND auth.uid()::text = (storage.foldername(name))[1]
            );

        DROP POLICY IF EXISTS "Users can read own files" ON storage.objects;
        CREATE POLICY "Users can read own files" ON storage.objects
            FOR SELECT USING (
                bucket_id = 'nexus-uploads'
                AND auth.uid()::text = (storage.foldername(name))[1]
            );

        DROP POLICY IF EXISTS "Users can delete own files" ON storage.objects;
        CREATE POLICY "Users can delete own files" ON storage.objects
            FOR DELETE USING (
                bucket_id = 'nexus-uploads'
                AND auth.uid()::text = (storage.foldername(name))[1]
            );
    END IF;
END $$;
