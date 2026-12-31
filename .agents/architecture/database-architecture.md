# Database Architecture (MongoDB & Mongoose)

Souvenir uses **MongoDB Atlas** with **Mongoose 9** (`apps/backend/src/database/`).

## 1. Collections & Ownership

Every user-owned collection (`users`, `sessions`, `password_reset_tokens`, `topics`, `notebooks`, `notebook_pages`, `page_versions`, `page_objects`, `reusable_blocks`, `assets`, `search_documents`, `search_histories`, `ai_conversations`, `ai_messages`, `ai_action_plans`) MUST scope queries and mutations by `ownerId` (or user `_id`).

## 2. Schema & Concurrency Conventions

- **Validation**: Enforce lengths, enums, and required fields in both DTOs and Mongoose schemas.
- **Indexes**: Define compound indexes matching actual query, sort, deduplication, and cleanup patterns (e.g., `{ ownerId: 1, notebookId: 1, pageNumber: 1 }`).
- **Optimistic concurrency**: `NotebookPage` and `PageObject` mutations use `revision` / `expectedRevision` checks and return `409 CONFLICT` on stale writes.
- **Atomic state transitions**: Use `findOneAndUpdate` with preconditions for token rotation, asset reference counting (`refCount`), and AI action-plan claiming (`status: 'pending'`).
- **Cascade deletions**: Deleting a topic cascades to its notebooks, pages, versions, page objects, search projections, and decrements asset references atomically or within a best-effort session-aware cleanup.
- **Transactions**: Use MongoDB sessions where multi-document consistency is needed, with clean fallback handling when standalone/test environments do not support transactions (`isTransactionUnsupportedError`).
