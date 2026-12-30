import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendEnvPath = path.resolve(__dirname, '../../.env');
const rootEnvPath = path.resolve(__dirname, '../../../.env');

// Load backend/.env first, then fill any missing/placeholder values from root .env
const backendParsed = fs.existsSync(backendEnvPath) ? dotenv.parse(fs.readFileSync(backendEnvPath)) : {};
const rootParsed = fs.existsSync(rootEnvPath) ? dotenv.parse(fs.readFileSync(rootEnvPath)) : {};

for (const [k, v] of Object.entries(rootParsed)) {
  const bVal = backendParsed[k];
  const isPlaceholder = !bVal || bVal.includes('your_') || bVal.includes('replace_with_');
  if (isPlaceholder && v && !v.includes('your_') && !v.includes('replace_with_')) {
    process.env[k] = v;
  } else if (bVal && !process.env[k]) {
    process.env[k] = bVal;
  }
}
for (const [k, v] of Object.entries(backendParsed)) {
  if (!process.env[k] && v) {
    process.env[k] = v;
  }
}

const DEFAULT_JWT_PLACEHOLDERS = [
  'replace_with_a_strong_64_char_random_secret',
  'mindmatrix-dev-secret-change-in-production-64chars',
];

function resolveSecret(envVal, label) {
  if (envVal && !DEFAULT_JWT_PLACEHOLDERS.includes(envVal) && envVal.length >= 32) {
    return envVal;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`SECURITY ERROR: ${label} must be set to a strong >=32 char secret in production.`);
  }
  return crypto.randomBytes(48).toString('hex');
}

export const env = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: resolveSecret(process.env.JWT_SECRET, 'JWT_SECRET'),
  jwtIssuer: 'mindmatrix-ai',
  jwtAudience: 'mindmatrix-ai-users',
  accessTokenExpiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || '15m',
  refreshTokenExpiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || '7d',
  webhookSecret: resolveSecret(process.env.WEBHOOK_SECRET, 'WEBHOOK_SECRET'),
  geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'nexus-uploads',
  maxFileSizeMb: parseInt(process.env.MAX_FILE_SIZE_MB || '50', 10),
};

export const isSupabaseConfigured = () =>
  Boolean(
    env.supabaseUrl &&
    env.supabaseServiceRoleKey &&
    !env.supabaseUrl.includes('your-project-id') &&
    !env.supabaseServiceRoleKey.includes('your_supabase') &&
    !env.supabaseServiceRoleKey.startsWith('sb_publishable_')
  );

export const isGeminiConfigured = () =>
  Boolean(env.geminiApiKey && !env.geminiApiKey.includes('your_google_gemini'));

export function validateProductionEnv() {
  if (env.nodeEnv !== 'production') return;

  const missing = [];
  if (!isSupabaseConfigured()) {
    missing.push('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY (must be a service_role/secret key, not sb_publishable_)');
  }
  if (!isGeminiConfigured()) {
    missing.push('GEMINI_API_KEY (or GOOGLE_API_KEY)');
  }
  if (missing.length > 0) {
    throw new Error(
      `PRODUCTION STARTUP ABORTED: Missing required environment variables in backend/.env: ${missing.join(', ')}. Local JSON/disk persistence is disabled in production.`
    );
  }
}
