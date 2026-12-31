# Notebook Pages (Prompt 08)

This document describes the Notebook Pages module, central template catalogue, numbering/concurrency model, cascade lifecycle, and frontend physical-notebook experience.

## Data Model & Indexes

Collection: `notebook_pages` (`apps/backend/src/modules/pages/schemas/notebook-page.schema.ts`)

Fields:

- `ownerId` (`ObjectId`, required, indexed)
- `notebookId` (`ObjectId`, required, indexed)
- `title` (`string`, required, trimmed, max 120 chars)
- `pageNumber` (`number`, required, min 1)
- `templateId` (`string`, enum of 9 template IDs)
- `documentVersion` (`number`, default `1`)
- `document` (`Mixed` structured JSON `{ type: 'doc', version: 1, content: [...] }`)
- `width`, `height` (`number`, canonical millimetres, range `50–1000`)
- `unit` (`'mm'`)
- `orientation`: `'portrait' | 'landscape'`
- `backgroundType`: `'plain' | 'ruled' | 'grid'`
- `backgroundColor` (`string`, 6-digit hex, default `'#fdfcf9'`)
- `showPageNumber` (`boolean`, default `true`)
- `createdAt`, `updatedAt`

Indexes:

- `{ notebookId: 1, pageNumber: 1 }` (**unique**) — prevents duplicate page numbers within any notebook.
- `{ ownerId: 1, notebookId: 1, pageNumber: 1 }` — accelerates owner-scoped ordered page listings.

## Template Catalogue (`apps/backend/src/modules/pages/page-templates.ts`)

Nine centralized templates:

1. `blank` — Blank
2. `ruled` — Ruled
3. `grid` — Grid
4. `cornell_notes` — Cornell Notes
5. `meeting_notes` — Meeting Notes
6. `study_notes` — Study Notes
7. `daily_planner` — Daily Planner
8. `weekly_planner` — Weekly Planner (A4 Landscape)
9. `todo_list` — To-do List (A5 Portrait)

## API Endpoints

All endpoints require `AuthGuard`; state-changing endpoints also enforce `CsrfGuard`.

| Method   | Path                                                 | Purpose                                                                 |
| -------- | ---------------------------------------------------- | ----------------------------------------------------------------------- |
| `GET`    | `/api/page-templates`                                | Retrieve the central 9-template catalogue                               |
| `POST`   | `/api/notebooks/:notebookId/pages`                   | Create a page appended at the end                                       |
| `GET`    | `/api/notebooks/:notebookId/pages`                   | List ordered page summaries (**excludes full `document`**)              |
| `PATCH`  | `/api/notebooks/:notebookId/pages/reorder`           | Two-phase sequential page reordering                                    |
| `GET`    | `/api/notebooks/:notebookId/pages/:pageId`           | Retrieve full page including structured `document`                      |
| `PATCH`  | `/api/notebooks/:notebookId/pages/:pageId`           | Update title, dimensions (mm), orientation, background, page visibility |
| `POST`   | `/api/notebooks/:notebookId/pages/:pageId/duplicate` | Copy settings & `document` and append at the end                        |
| `DELETE` | `/api/notebooks/:notebookId/pages/:pageId`           | Delete page and renumber remaining (rejects deleting the final page)    |

## Numbering, Concurrency & Lifecycle

- **Initial page**: Both `POST /api/notebooks` and `POST /api/notebooks/with-cover` atomically create one `Blank` page (`pageNumber: 1`) inside a MongoDB transaction (with standalone fallback, compensating notebook delete, and Cloudinary cover cleanup on failure).
- **Legacy initialization**: `GET /api/notebooks/:notebookId/pages` idempotently initializes page 1 if a legacy notebook has 0 pages; duplicate-key `11000` errors on concurrent requests are safely ignored.
- **Appends & Duplicates**: Retry up to 5 times on MongoDB `11000` collisions.
- **Reordering & Deletion**: Run two-phase `bulkWrite` (temporary offset `1_000_000 + index + 1` → final `1..N`) inside a transaction with standalone fallback, preventing temporary unique-index conflicts.
- **Cascades**: Deleting a notebook deletes all its pages; deleting a topic deletes its notebooks and all of their pages before cleaning up Cloudinary cover assets post-commit.

## Frontend Architecture

Under `apps/frontend/src/features/pages/`:

- `page-surface.tsx` — CSS-based plain, ruled, and grid paper surfaces scaled proportionally to mm dimensions, supporting light/dark ink and structured template layout previews.
- `page-thumbnail-rail.tsx` — Collapsible sidebar (desktop) / drawer (tablet & mobile) with mini thumbnails, drag-and-drop handles, keyboard `ArrowUp`/`ArrowDown`, and accessible Move Up / Move Down buttons.
- `add-page-dialog.tsx` — 9-template selector, presets (`A4`, `A5`, `Letter`, `Legal`, `Custom`), display units (`mm`, `cm`, `in`), orientation, background type, and color.
- `page-settings-drawer.tsx` — Right-side drawer editing settings with canonical mm conversion on submit (preserves existing `document`).
- `notebook-pages-workspace.tsx` — Integrated into `/notebooks/[notebookId]` with toolbar actions, Prev/Next, jump dropdown, optimistic reordering with rollback, and delete confirmation.

No rich-text editor, drawing canvas, autosave, undo/redo, export, or AI editing features are included in Prompt 08.

## Autosave, Local Draft Recovery & Revision Concurrency (Prompt 11)

- **Optimistic Concurrency (`notebook_pages.revision`):** Every page carries a monotonically increasing `revision` integer initialized to `1`. Legacy documents without a stored `revision` field default to `1` on read and match `{ $or: [{ revision: 1 }, { revision: { $exists: false } }] }` on their first revisioned update.
- **Atomic Updates:** `PATCH /api/notebooks/:notebookId/pages/:pageId/document` **requires** `expectedRevision` (`400` if omitted) and atomically verifies `ownerId`, `notebookId`, `_id`, and `expectedRevision` while setting `revision: expectedRevision + 1`. Stale revisions return `409 Conflict` with safe metadata: `{ conflictType: 'REVISION_CONFLICT', pageId, expectedRevision, currentRevision }`. `PATCH /api/notebooks/:notebookId/pages/:pageId` (settings) also supports optional `expectedRevision` and bumps `revision` atomically.
- **Autosave Coordinator (`apps/frontend/src/features/pages/persistence/save-coordinator.ts`):** Centralized per-page state machine (`idle`, `dirty`, `saving`, `saved`, `offline`, `retrying`, `error`, `conflict`) with `1200ms` debounce, snapshot coalescing, serialized per-page writes, independent multi-page queues, unchanged-content suppression, explicit flush on page switch/duplicate/create, exponential backoff with jitter for transient errors (`408`/`429`/`5xx`/network), zero retries on permanent `4xx` or `409`, and immediate offline pause/online resume.
- **IndexedDB Draft Persistence (`apps/frontend/src/features/pages/persistence/draft-store.ts`):** Native browser IndexedDB (`souvenir-drafts-v1`, store `pageDrafts`, key `${userId}:${notebookId}:${pageId}`). Never stores auth tokens, cookies, or secrets. Enforces `localSequence` ordering so older async writes/sync confirmations never clobber or remove newer drafts. Handles unavailable/quota/upgrade/transaction/corrupt records gracefully. Synced drafts are compacted immediately after server confirmation; explicit logout runs `cleanupSyncedUserDrafts` to remove **only** already-synchronized drafts while preserving unsynchronized and conflicting drafts isolated to that user's ID until they sign back in.
- **Recovery & Conflict Dialogs:** Opening a page checks IndexedDB for unsynchronized drafts and offers explicit **Restore local draft**, **Keep server version**, and **Review both versions** actions (side-by-side safe plain-text preview). HTTP `409` pauses retries, preserves the local draft, fetches the latest server copy, and requires explicit confirmation before replacing server data or discarding local changes.
- **Lifecycle Protection:** `beforeunload` warning attaches **only** when unsaved changes exist; controlled page switches trigger non-blocking background flush; deleting a page disposes its queue and local draft cleanly.

## Notebook Page Version History (Prompt 12)

- **Collection (`page_versions`):** `apps/backend/src/modules/pages/schemas/page-version.schema.ts` stores `ownerId`, `notebookId`, `pageId`, `sourceRevision`, `snapshotType` (`'automatic' | 'named'`), `reason` (`'auto_edit' | 'checkpoint' | 'pre_restore' | 'settings_change'`), optional `label` (max 120 chars), canonical SHA-256 `contentHash`, `documentVersion`, validated `document`, and `settings` (`title`, dimensions in `mm`, `orientation`, `backgroundType`, `backgroundColor`, `showPageNumber`).
- **Snapshot & Retention Policy (`page-versions.constants.ts`):**
  - Automatic `auto_edit` snapshots capture the first saved edit and throttle subsequent auto snapshots to at most once every 5 minutes (`PAGE_VERSION_AUTO_INTERVAL_MS`), skipping identical `contentHash` payloads.
  - Pre-restore (`pre_restore`) and settings (`settings_change`) snapshots bypass the 5-minute throttle while still deduplicating identical content.
  - Up to `30` automatic snapshots are retained per page (`MAX_AUTO_VERSIONS_PER_PAGE`). **Named checkpoints are never auto-pruned.**
- **Endpoints (`AuthGuard`, `CsrfGuard` on mutations):**
  - `GET /api/notebooks/:notebookId/pages/:pageId/versions?page=1&limit=20` — paginated version metadata (excludes full `document`).
  - `GET /api/notebooks/:notebookId/pages/:pageId/versions/:versionId` — full snapshot for read-only preview.
  - `POST /api/notebooks/:notebookId/pages/:pageId/versions` — create a named checkpoint of current persisted state.
  - `POST /api/notebooks/:notebookId/pages/:pageId/versions/:versionId/restore` — restore historical snapshot as a **new** revision (`expectedRevision + 1`) with HTTP `409 Conflict` detection and automatic `pre_restore` safety snapshot.
- **Cascades & UI:** Deleting a page, notebook, or topic cascades to associated `page_versions`. Frontend `VersionHistoryDialog` is lazy-loaded via `next/dynamic`, renders read-only Tiptap previews, flushes unsaved edits before checkpointing/restoring, and clears stale local drafts on restore via `PageSaveCoordinator.resolveKeepServer`.

## Advanced Tiptap v3 Editor Expansion (Prompt 14)

- **Extensions & NodeViews (`apps/frontend/src/features/pages/editor/`):**
  - Checklists (`TaskList`, `TaskItem` with nesting), resizable tables (`Table`, `TableRow`, `SouvenirTableHeader`, `SouvenirTableCell` with `backgroundColor` and `align`, merge/split cells, horizontal `.tableWrapper` scrolling).
  - KaTeX mathematical equations (`InlineMath`, `BlockMath` with `trust: false` and live-preview `MathEditorDialog`).
  - Syntax-highlighted code blocks (`CodeBlockLowlight` + `lowlight` for JS/TS/HTML/CSS/JSON/Python/Bash/SQL, language selector, copy button).
  - Embedded media (`MediaEmbed` backed by centralized `AssetsService` `assetId`s, `widthPercent` `25–100`, captions, replace/remove; backend `assertAssetsOwned` enforced on save/restore).
  - `/` Slash command menu (`@tiptap/suggestion`), contextual `BubbleMenu` (`@tiptap/react/menus`), `PageBreak` node, in-page ProseMirror `FindReplaceExtension` + notebook-wide `GET /api/notebooks/:notebookId/pages/search`, and `ReusableBlocksDialog`.
- **Headers & Footers:** Notebook-level `defaultHeader`/`defaultFooter` with per-page `headerOverride`/`footerOverride` (`inherit | custom | none`) rendered in dedicated non-overlapping `PageSurface` bands.

## Image Workspace & Manipulation (Prompt 15)

- **Flow-Embedded Images (`mediaEmbed`):** Supports file picker, drag-and-drop, clipboard paste (with in-flight duplicate-upload guard), and Asset Library reuse. Stores non-destructive transformation metadata (`widthPercent`, `aspectLocked`, `rotation`, `flipX`, `flipY`, `crop` percentages, `opacity`, `borderRadius`, `borderWidth`, `borderColor`, `shadow`) and layout modes (`inline`, `block`, `wrap-left`, `wrap-right`, `align`).
- **Positioned Floating Images (`page_objects`):** Stored separately from Tiptap JSON in canonical `mm` coordinates anchored to the page's top-left corner (`/api/notebooks/:notebookId/pages/:pageId/objects`). Supports pointer drag/resize with grid/edge/center snapping and alignment guides, keyboard nudging, `above`/`behind` text layering, z-order controls, duplication, and revision-based optimistic concurrency.
- **Version History Integration:** `PageVersion` records include `objectsSnapshot` alongside Tiptap `document` and `settings`; restoring a version validates asset ownership and restores both flow and positioned image states.

## Hybrid Canvas & Handwriting Engine (Prompt 16)

- **Two Coordinated Layers:** Layer A (Tiptap v3 document flow) and Layer B (`HybridCanvasLayer` rendering `ink` + `shape` on DPR-scaled HTML5 `<canvas>` and `image` + selection/group handles in DOM overlay, layered `above` or `behind` text).
- **Tools & Input (`CanvasToolbar`):** `select`, `pen` (pressure/tilt-aware Pointer Events with practical palm-rejection while a stylus stroke is active), `highlighter` (multiply blend & configurable opacity), `eraser-stroke`, `eraser-partial` (geometric segment splitting), `shape-rect | shape-ellipse | shape-line | shape-arrow`, and `lasso` selection.
- **Grouping & Undo/Redo:** `groupId` groups compatible positioned objects for unified dragging/ungrouping. `CanvasHistoryManager` maintains a bounded per-page undo/redo stack (60 entries) separate from ProseMirror history.
- **Offline Recovery & Conflicts:** `CanvasSaveCoordinator` + `IndexedDbCanvasDraftStore` persist unsynced canvas edits offline, pause/resume on connectivity changes, and surface `CANVAS_REVISION_CONFLICT` (`409`) resolution without overwriting text drafts or newer server state.
- **Known Limitations:** Stylus pressure/tilt and palm rejection depend on browser/device Pointer Events hardware support and degrade gracefully on mouse/standard touch devices.

## Handwriting Recognition & OCR → Editable Text (Prompt 17)

- **Explicit User-Triggered Recognition:** Selecting one or more `ink` strokes (via click or lasso) enables the `Recognize` action in `CanvasToolbar`. Only the selected strokes are rendered to an offscreen white-background PNG (`renderSelectedStrokesToPngDataUrl`) and sent to the backend.
- **Preview & Confirmation (`HandwritingRecognitionDialog`):** Lazy-loaded modal lets the user edit recognized plain text, copy it, retry, cancel, or choose **Insert & Keep Handwriting** (default) or **Insert & Replace Strokes**. Confidence is shown only if returned by the provider.
- **Safe Tiptap Insertion & Search Readiness:** `plainTextToTiptapNodes` inserts plain-text paragraphs via `editor.chain().focus().insertContent(nodes).run()` (never HTML), participating in Tiptap undo/redo, `PageSaveCoordinator`, and `GET /api/notebooks/:notebookId/pages/search`. Stroke deletion only runs after Tiptap insertion succeeds and is undoable via `CanvasHistoryManager`.
