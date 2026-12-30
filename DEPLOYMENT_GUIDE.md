# MINDMATRIX AI — Production Deployment Guide

## 1. Database & Storage Setup (Supabase)

1. Create a new project on [Supabase](https://supabase.com).
2. Open the **SQL Editor** and execute the full contents of `supabase/migrations/001_initial_schema.sql`.
   - This enables `uuid-ossp`, `pgcrypto`, and `vector` (`pgvector`).
   - Creates `users`, `profiles`, `files`, `content_chunks`, `conversations`, `messages`, `ai_reports`, and `activity_logs` with foreign keys, indexes, and Row Level Security (RLS).
   - Creates the `match_content_chunks` RPC function for semantic similarity search.
3. Go to **Storage** → **New Bucket** → Create a private bucket named `mindmatrix-files`.
4. Copy your **Project URL** (`SUPABASE_URL`) and **Service Role Key** (`SUPABASE_SERVICE_ROLE_KEY`) from **Project Settings → API**.

---

## 2. Backend Deployment (Render or Railway)

### Option A: Render
1. Push this repository to GitHub (`mindmatrix-ai`).
2. On Render, click **New +** → **Blueprint** (or **Web Service**) and connect your repo.
3. `render.yaml` is pre-configured with `rootDir: backend`, `npm install`, `npm start`, and `/api/health`.
4. Configure Environment Variables in Render:
   - `NODE_ENV=production`
   - `FRONTEND_URL=https://your-vercel-app.vercel.app`
   - `JWT_SECRET=<64-char-random-secret>`
   - `GEMINI_API_KEY=<your-google-gemini-api-key>`
   - `GEMINI_MODEL=gemini-3.8-flash`
   - `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`
   - `SUPABASE_URL=<your-supabase-url>`
   - `SUPABASE_SERVICE_ROLE_KEY=<your-supabase-service-role-key>`
   - `SUPABASE_STORAGE_BUCKET=mindmatrix-files`

### Option B: Railway
1. Create a new project on Railway from your GitHub repo.
2. Set the root directory to `backend`, build command `npm install`, start command `npm start`.
3. Add the same environment variables listed above.

---

## 3. Frontend Deployment (Vercel)

1. On [Vercel](https://vercel.com), import your `mindmatrix-ai` GitHub repository.
2. Set **Root Directory** to `frontend`.
3. Framework Preset: **Vite** (`npm run build`, output directory `dist`).
4. Add Environment Variable:
   - `VITE_API_URL=https://your-backend-service.onrender.com/api`
5. Deploy. `frontend/vercel.json` handles SPA client-side routing automatically.
