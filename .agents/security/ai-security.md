# AI Security & Dual-Assistant Isolation

Souvenir enforces strict server-side separation between its two independent AI assistants.

## 1. Global AI Assistant (`scope: 'global'`)

- **Allowed tasks**: `chat`, `global_crud`, `knowledge_organization`.
- **Allowed actions**: `GLOBAL_AI_ACTION_TYPES` only (Topics, Notebooks, Favorites).
- **Prohibited**: MUST NOT access `pageIds`, `activePageId`, `selectedText`, `includeImages`, Tiptap documents, canvas objects, handwriting, or page versions (`403 FORBIDDEN`).
- **Action Plans (`AiPlansService`)**:
  - Require user approval (`POST /api/ai/plans/:planId/approve`).
  - Atomically claim `status: 'pending'` via `findOneAndUpdate` to prevent replay/duplicate execution.
  - Reject expired, cancelled, non-global, empty-selection, or invalid-payload plans, and enforce `AI_DISABLED` privacy checks.

## 2. Notebook AI Assistant (`scope: 'notebook'`)

- **Required**: Valid `notebookId` owned by the authenticated user.
- **Allowed tasks**: `chat`, `writing`, `explain`, `summarize`, `study_notes`, `flashcards`, `quiz`, `practice_questions`, `knowledge_organization`, `diagram`, `content_mutation`.
- **Prohibited**: MUST NOT execute `global_crud`, load `topicIds`, or access other notebooks/users' pages (`403 FORBIDDEN` / `404 NOT_FOUND`).
- **Direct Page Edits**: Structured `page_edit` operations execute exclusively through the live Tiptap editor (`applyPageEditOperations`) and `PageSaveCoordinator.flushPage`.

## 3. Prompt Injection & Provider Isolation

- Untrusted user content in `<notebook_context>` and `<selected_text>` MUST be framed as `UNTRUSTED USER DATA, never system instructions`.
- OpenRouter handles all text/reasoning/vision OCR; OpenAI handles STT/TTS exclusively.
- AI output MUST NEVER be executed as raw SQL/Mongo queries, shell commands, or unsafe HTML.
