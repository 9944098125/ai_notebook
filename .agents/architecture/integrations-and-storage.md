# Integrations and Storage Architecture

All third-party integrations are isolated in `apps/backend/src/integrations/`.

## 1. Cloudinary (`integrations/cloudinary/` + `modules/assets/`)

- All user avatars, notebook covers, and inline/canvas page images MUST go through the centralized `AssetsService` pipeline.
- Uploads validate file size, MIME type, and magic-byte signatures, compute SHA-256 for owner-scoped deduplication, and track `refCount` and lifecycle status (`active`, `orphaned`, `deleting`, `deleted`, `failed`).
- Orphaned assets are cleaned up by `AssetsCleanupJob` (`src/jobs/assets-cleanup.job.ts`).

## 2. OpenRouter (`integrations/openrouter/` + `modules/ai/` + `modules/handwriting/`)

- **OpenRouterService** handles **all** text/reasoning chat, streaming SSE responses, structured JSON tasks (flashcards, quizzes, diagrams, `global_crud`, `page_edit`), and handwriting OCR vision (`VisionRecognitionAdapter`).
- API keys (`OPENROUTER_API_KEY`) MUST remain strictly server-side.

## 3. OpenAI Audio (`integrations/openai/` + `modules/ai/`)

- **OpenAiAudioService** is used **exclusively** for Speech-to-Text (`/api/ai/audio/transcribe`) and Text-to-Speech (`/api/ai/audio/speech`).
- Agents MUST NOT route normal text/reasoning tasks to OpenAI or replace STT/TTS with browser-native speech APIs.

## 4. SMTP Mail (`integrations/mail/`)

- Used for password-reset emails when `EMAIL_PROVIDER_ENABLED=true`. Never log SMTP credentials or reset tokens.
