# MINDMATRIX AI

> **"One AI Workspace. Every Format. Connected Intelligence."**

MINDMATRIX AI is a production-grade multimodal knowledge intelligence platform built with React, Node.js, Express, Supabase PostgreSQL (`pgvector`), and the Google Gemini API (`@google/genai`). It unifies text, PDFs (including scanned PDFs via OCR), Word documents, images, audio recordings, and video files into a single searchable, cross-modal AI workspace.

---

## Key Capabilities

- **Multimodal Ingestion Pipelines**:
  - **Documents & Text**: PDF (`pdf-parse` + Gemini multimodal OCR for scanned PDFs), DOCX (`mammoth`), TXT/MD/CSV.
  - **Images**: Gemini Vision scene/diagram/chart interpretation + Tesseract OCR fallback.
  - **Audio**: Timestamped transcription, summaries, key topics, and action items.
  - **Video**: FFmpeg metadata & keyframe extraction + Gemini multimodal scene & audio understanding.
- **Cross-Modal AI Knowledge Assistant**: Streaming SSE chat that connects facts across multiple modalities, distinguishes directly supported findings from AI interpretation and unverified gaps, and cites filenames, page numbers, and timestamps.
- **Semantic Vector Search**: Powered by `gemini-embedding-001` (768-dim vectors) and PostgreSQL `pgvector` (`match_content_chunks` RPC), with automatic keyword fallback.
- **AI Report Generator**: 8 structured report templates with inline editing and formatted PDF export (`pdfkit`).
- **Zero-Trust Security**: `bcrypt` password hashing, JWT authentication, Zod request validation, Helmet security headers, CORS allowlisting, rate limiting, and Supabase Row Level Security (RLS).

---

## Quick Start (Local Development)

### 1. Configure Environment Variables

Copy `.env.example` to `backend/.env` and `frontend/.env`:

```bash
cp .env.example backend/.env
```

Set at minimum:
- `JWT_SECRET` (strong random string)
- `GEMINI_API_KEY` (from Google AI Studio)
- `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` (optional for local dev — falls back to persistent local JSON/disk store when omitted)

### 2. Run Backend

```bash
cd backend
npm install
npm run dev
```

### 3. Run Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## Testing

```bash
cd backend
npm test
```

```bash
cd frontend
npm run build
```

---

## Documentation

- [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) — Supabase, Render/Railway, and Vercel deployment instructions
- [API_DOCS.md](./API_DOCS.md) — Complete REST API reference
- [supabase/migrations/001_initial_schema.sql](./supabase/migrations/001_initial_schema.sql) — PostgreSQL + `pgvector` + RLS schema
# MINDMATRIX-AI
