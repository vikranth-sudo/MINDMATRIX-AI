# MINDMATRIX AI — REST API Documentation

Base URL: `/api` (e.g. `http://localhost:5000/api`)

All protected routes require header:
`Authorization: Bearer <jwt_token>`

## Health
- `GET /api/health` — Returns service status and Gemini/Supabase integration state.

## Authentication
- `POST /api/auth/register` — `{ email, password, fullName }` → Returns `{ token, user }`.
- `POST /api/auth/login` — `{ email, password }` → Returns `{ token, user }`.
- `GET /api/auth/me` — Returns current authenticated user and profile.
- `PATCH /api/auth/profile` — `{ fullName?, avatarUrl?, preferences? }` → Updates user profile.

## Files
- `POST /api/files/upload` — Multipart `files` (max 10 files, 50MB each). Queues async multimodal processing.
- `GET /api/files?search=&type=` — Lists user's files.
- `GET /api/files/:id` — Returns file details, signed preview URL, and extracted `chunks`.
- `GET /api/files/:id/status` — Returns `{ processingStatus, processingProgress, errorMessage }`.
- `PATCH /api/files/:id` — `{ fileName }` → Renames file.
- `DELETE /api/files/:id` — Deletes file from storage and database.

## AI Intelligence
- `POST /api/ai/chat` — `{ conversationId?, message, fileIds?, stream? }` → Cross-modal RAG chat (supports SSE streaming when `stream: true`).
- `POST /api/ai/summarize` — `{ fileId?, text?, style? }` → Summarizes file or text.
- `POST /api/ai/analyze` — `{ fileIds, prompt? }` → Multi-file cross-modal analysis.
- `POST /api/ai/extract` — `{ fileId?, text?, extractType? }` → Entities, keywords, dates, action items.
- `POST /api/ai/search` — `{ query, modalities?, fileIds?, limit? }` → Semantic vector search with keyword fallback.

## Conversations
- `GET /api/conversations` — Lists user conversations.
- `POST /api/conversations` — `{ title?, selectedFileIds? }` → Creates conversation.
- `GET /api/conversations/:id` — Returns conversation with message history.
- `PATCH /api/conversations/:id` — Updates title or selected files.
- `DELETE /api/conversations/:id` — Deletes conversation.

## Reports
- `POST /api/reports/generate` — `{ title, reportType, fileIds, instructions? }` → Generates & saves AI report.
- `GET /api/reports` — Lists user reports.
- `GET /api/reports/:id` — Returns report details.
- `PATCH /api/reports/:id` — Updates report title/content.
- `DELETE /api/reports/:id` — Deletes report.
- `GET /api/reports/:id/pdf` — Downloads formatted PDF report.

## Dashboard & Activity
- `GET /api/dashboard/overview` — Returns KPIs, recent files, conversations, activities, and system status.
- `GET /api/dashboard/activity?limit=50` — Returns user activity log.
