import { createClient } from '@supabase/supabase-js';
import { env, isSupabaseConfigured } from './env.js';
import { logger } from '../utils/logger.js';

let supabaseClient = null;

if (isSupabaseConfigured()) {
  supabaseClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export const supabase = supabaseClient;

export async function ensureStorageBucket() {
  if (!supabase) return { ok: false, reason: 'Supabase not configured' };
  try {
    const { data: bucket, error } = await supabase.storage.getBucket(env.supabaseStorageBucket);
    if (bucket) {
      return { ok: true, created: false, bucket: env.supabaseStorageBucket };
    }
    if (error) {
      const { error: createErr } = await supabase.storage.createBucket(env.supabaseStorageBucket, {
        public: false,
        fileSizeLimit: env.maxFileSizeMb * 1024 * 1024,
      });
      if (createErr) {
        return { ok: false, reason: createErr.message };
      }
      logger.info(`Created private Supabase Storage bucket: ${env.supabaseStorageBucket}`);
      return { ok: true, created: true, bucket: env.supabaseStorageBucket };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err.message };
  }
}

export async function verifySupabaseConnection() {
  if (!supabase) {
    return {
      connected: false,
      tablesReady: false,
      storageReady: false,
      message: 'SUPABASE_URL or service_role SUPABASE_SERVICE_ROLE_KEY not configured.',
    };
  }

  const { error: tableErr } = await supabase.from('users').select('id').limit(1);
  const tablesReady = !tableErr;
  const bucketRes = await ensureStorageBucket();

  return {
    connected: tablesReady,
    tablesReady,
    storageReady: bucketRes.ok,
    message: tableErr
      ? `Database schema check failed: ${tableErr.message}`
      : bucketRes.ok
        ? `Connected to Supabase PostgreSQL & Storage (${env.supabaseStorageBucket})`
        : `Database connected, storage bucket error: ${bucketRes.reason}`,
  };
}
