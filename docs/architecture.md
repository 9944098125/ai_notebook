# Souvenir Architecture Foundation

This document summarizes the Phase 1 architectural baseline for **Souvenir**.

## High-Level Topology

```text
Browser (http://localhost:3000)
   │
   ▼
apps/frontend (Next.js App Router, React 19, Tailwind CSS v4)
   │  REST over HTTP (NEXT_PUBLIC_API_URL=http://localhost:5050/api)
   ▼
apps/backend (NestJS 12, Express 5, /api global prefix)
   ├── Middleware: Request correlation ID (x-request-id)
   ├── Security: helmet headers, explicit CORS, 1mb body limits
   ├── Validation: Global ValidationPipe (whitelist + forbidNonWhitelisted)
   ├── Logging: Structured JSON LoggingInterceptor
   ├── Errors: AllExceptionsFilter (safe JSON envelope, no secret/stack leaks)
   ├── Docs: Swagger/OpenAPI at /api/docs
   └── Database: MongoDB Atlas via Mongoose 9 (DatabaseModule)
```

## Separation of Concerns

### Frontend (`apps/frontend/src/`)

- `app/` — Route segments, root layout (fonts + theme provider), loading, error, global-error, and not-found boundaries.
- `components/ui/` — Reusable shadcn/ui + Radix primitives (`Button`, `Badge`, `Card`, `DropdownMenu`).
- `components/layout/` — Shell chrome (`AppShell`).
- `components/shared/` — Cross-feature helpers (`ThemeProvider`, `ThemeToggle`, `FadeIn`).
- `features/` — Future domain features (empty until implemented).
- `hooks/` — Reusable React hooks (`useMounted`).
- `lib/` — Utility helpers (`cn`). Ready for future API client and Tiptap/ProseMirror extensions.
- `stores/` — Minimal Zustand shell store (`useUiStore`). Feature stores stay inside `features/<name>/`.
- `styles/` — Tailwind CSS v4 theme tokens, paper-grid utilities, and light/dark palettes (`globals.css`).
- `types/` — Shared frontend TypeScript interfaces (`common.ts`).
- `config/` — Zod-validated public environment config (`env.ts`) and site metadata (`site.ts`).

### Backend (`apps/backend/src/`)

- `common/` — Cross-cutting constants, decorators (`@RequestId`), filters (`AllExceptionsFilter`), guards (reserved), interceptors (`LoggingInterceptor`), middleware (`requestIdMiddleware`), pipes (`createGlobalValidationPipe`), and redaction utils.
- `config/` — Global `@nestjs/config` wrapper, Zod validator (`env.schema.ts`), and typed configuration factory (`configuration.ts`).
- `database/` — `DatabaseModule` configuring Mongoose asynchronously with safe lifecycle logging and non-blocking initial connection handling so `/api/health` degrades cleanly if Atlas is temporarily unreachable.
- `health/` — `HealthController` and `HealthService` exposing `/api/health` and `/api/health/live`.
- `modules/` — Future business domain modules.
- `integrations/` — Future third-party vendor adapters (OpenRouter, OpenAI Speech, Cloudinary, SMTP).
- `jobs/` — Future background jobs.

## Environment Strategy

| File                         | Purpose                                              | Tracked in Git |
| ---------------------------- | ---------------------------------------------------- | -------------- |
| `inputs.txt`                 | Original prepared environment source (read-only)     | No             |
| `apps/frontend/.env`         | Browser-safe `NEXT_PUBLIC_*` values                  | No             |
| `apps/frontend/.env.example` | Safe frontend template                               | Yes            |
| `apps/backend/.env`          | Private server-side credentials and runtime settings | No             |
| `apps/backend/.env.example`  | Safe backend template                                | Yes            |

## Future Readiness

- **Rich-text editor**: `@tiptap/react`, `@tiptap/pm`, and `@tiptap/starter-kit` are installed in `apps/frontend` without premature editor UI.
- **Forms & validation**: `react-hook-form`, `@hookform/resolvers`, and `zod` are installed in `apps/frontend`.
- **State management**: `zustand` is configured with a minimal `useUiStore`.
- **Backend integrations**: Environment variables for OpenRouter, OpenAI Speech, Cloudinary, SMTP, and rate limiting are validated and structured under typed `ConfigService` namespaces.

## Centralized Asset Management (Prompt 13)

- **Collection (`assets`):** `apps/backend/src/modules/assets/schemas/asset.schema.ts` stores `ownerId`, `provider` (`cloudinary`), `publicId`, `secureUrl`, `resourceType` (`image`), `format`, `mimeType`, `fileSize`, `width`, `height`, lowercase `sha256`, `refCount`, `status` (`active | orphaned | deleting | deleted | failed`), `lastReferencedAt`, `orphanedAt`, `deletionAttempts`, and `lastError`.
- **Upload Pipeline (`AssetsService.uploadForOwner`):** Server-side enforces `5 MB` cap, allowlisted MIME types (`image/jpeg`, `image/png`, `image/webp`), binary magic-byte signatures, UUID-safe filenames, and SHA-256 hashing. Only uploads to Cloudinary (`CloudinaryService` using `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) when no reusable `(ownerId, sha256, resourceType)` asset exists. Concurrent duplicate races (`11000`) and DB persistence failures automatically clean up extra uploaded Cloudinary objects.
- **Reference Counting & Migrations:** `UsersService` (avatars via `avatarAssetId`) and `NotebooksService` (covers via `coverAssetId`) integrate with `AssetsService.addReference` / `removeReference` / `replaceReference` / `recalculateReferenceCounts` while preserving legacy `avatarPublicId` and `coverImagePublicId` for zero-downtime compatibility. `AssetsService.migrateExistingAssets()` idempotently backfills legacy references.
- **Endpoints (`AuthGuard`, `CsrfGuard` on `POST`):**
  - `POST /api/assets/upload?context=general|avatar|cover` — validated, owner-deduplicated upload returning `AssetDto` (with `optimizedUrl` `f_auto,q_auto` and `thumbnailUrl` `w_320,c_limit,f_auto,q_auto`).
  - `GET /api/assets` — paginated owner-scoped asset listing with `resourceType` and `status` filters.
  - `GET /api/assets/:assetId` — single owner-scoped asset metadata (`404` for unowned).
- **Orphan Cleanup Job (`apps/backend/src/jobs/assets-cleanup.job.ts`):** Native Node hourly sweep (`unref()` timer, disabled in `test`) runs `AssetsService.runOrphanCleanup()` on zero-reference `orphaned` assets older than `24 hours`, atomically claims `orphaned -> deleting` to prevent concurrent worker double-deletion, rechecks live `users` and `notebooks` references immediately before calling Cloudinary `destroy`, and records `deleted` or `failed`.

- **Reusable Blocks (`apps/backend/src/modules/reusable-blocks/`):** Owner-scoped `reusable_blocks` collection with REST endpoints (`/api/reusable-blocks`), CSRF protection, and canonical `validatePageDocument` + `AssetsService.assertAssetsOwned` enforcement so saved snippets only reference valid nodes and owned assets.
- **Positioned Page Objects (`apps/backend/src/modules/page-objects/`):** Dedicated `page_objects` collection storing freely positioned image objects in canonical `mm` coordinates (`xMm`, `yMm`, `widthMm`, `heightMm`, `rotation`, `zIndex`, `layer: 'above' | 'behind'`, non-destructive `crop`, `style`, `revision`, `groupId`). Ownership is enforced against `ownerId`, `notebookId`, and `pageId`; asset `src` is derived server-side from owned `Asset` records. `AssetsService.recalculateReferenceCounts`, `runOrphanCleanup`, and `DELETE /api/assets/:assetId` count live references across `users`, `notebooks`, `notebook_pages`, `page_objects`, and `reusable_blocks`.
- **Hybrid Canvas & Handwriting (`page_objects` + `NotebookPage.canvasRevision`):** Extended `PageObject` into a discriminated union (`image | ink | shape`) in canonical `mm` coordinates. Added `PUT /api/notebooks/:notebookId/pages/:pageId/objects/sync` with `expectedCanvasRevision` optimistic concurrency so strokes, shapes, groups, and positioned images sync atomically and integrate with `IndexedDbCanvasDraftStore` (`souvenir-canvas-drafts-v1`), `CanvasSaveCoordinator`, and `PageVersion.objectsSnapshot`.
- **Handwriting Recognition (`apps/backend/src/modules/handwriting/`):** Provider-independent `HandwritingRecognitionAdapter` (`HANDWRITING_RECOGNITION_ADAPTER` token) implemented by `OpenRouterVisionHandwritingAdapter` (`OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`, `OPENROUTER_MODEL`). Endpoint `POST /api/notebooks/:notebookId/pages/:pageId/handwriting/recognize` is owner-scoped, CSRF-protected, rate-limited (20 req/min per user), and never logs raw handwriting content or images.
