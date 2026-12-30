import app from './app.js';
import { env, isGeminiConfigured, isSupabaseConfigured, validateProductionEnv } from './config/env.js';
import { verifySupabaseConnection } from './config/supabase.js';

validateProductionEnv();

app.listen(env.port, async () => {
  const supaStatus = isSupabaseConfigured() ? await verifySupabaseConnection() : null;

  console.log(`\n==================================================`);
  console.log(`  NEXUS / MINDMATRIX AI Backend running on port ${env.port}`);
  console.log(`  Environment : ${env.nodeEnv}`);
  console.log(`  Gemini AI   : ${isGeminiConfigured() ? `Connected (${env.geminiModel})` : 'Demo Mode (Set GEMINI_API_KEY or GOOGLE_API_KEY in backend/.env)'}`);
  console.log(
    `  Supabase DB : ${
      supaStatus
        ? supaStatus.message
        : 'Dev Fallback (Set SUPABASE_URL & service_role SUPABASE_SERVICE_ROLE_KEY in backend/.env)'
    }`
  );
  console.log(`==================================================\n`);
});
