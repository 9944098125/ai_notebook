# Notebook Management (Prompt 7)

This document describes the Notebook Management backend module, MongoDB schema, Cloudinary cover lifecycle, topic cascade deletion, frontend routes, and verification commands.

## Data Model & Indexes

Collection: `notebooks` (`apps/backend/src/modules/notebooks/schemas/notebook.schema.ts`)

Fields:

- `ownerId` (`ObjectId`, required, indexed) — Owning authenticated user.
- `topicId` (`ObjectId | null`, default `null`, indexed) — Optional parent Topic; `null` represents an independent notebook.
- `title` (`string`, required, trimmed, max 120 chars).
- `description` (`string`, default `""`, max 1000 chars).
- `subtitle` (`string`, default `""`, max 160 chars).
- `coverType`: `'color' | 'gradient' | 'pattern' | 'image'` (default `'gradient'`).
- `coverColor`: curated preset (`sage`, `indigo`, `amber`, `rose`, `slate`, `teal`, `violet`, `emerald`, `charcoal`, `cream`).
- `coverGradient`: curated preset (`forest`, `dusk`, `sunrise`, `ocean`, `lavender`, `paper`).
- `coverPattern`: `'none' | 'dots' | 'grid' | 'lines' | 'diagonal' | 'waves'`.
- `coverIcon`: `'book' | 'feather' | 'sparkles' | 'code' | 'flask' | 'compass' | 'layers' | 'lightbulb' | 'music' | 'heart' | 'star' | 'none'`.
- `coverImageUrl` (`string | null`) — Secure Cloudinary delivery URL (server-assigned only; arbitrary remote URLs are rejected).
- `coverImagePublicId` (`string | null`, `select: false`) — Internal Cloudinary public ID stripped from JSON/object serialization.
- `isFavorite` (`boolean`, default `false`).
- `sortOrder` (`number`, default `0`).
- `lastOpenedAt` (`Date | null`, default `null`).
- `createdAt`, `updatedAt` (Mongoose timestamps).

Compound indexes cover owner-scoped listing and sorting:

- `{ ownerId: 1, updatedAt: -1, _id: -1 }`
- `{ ownerId: 1, createdAt: -1, _id: -1 }`
- `{ ownerId: 1, lastOpenedAt: -1, _id: -1 }`
- `{ ownerId: 1, sortOrder: 1, _id: 1 }`
- `{ ownerId: 1, topicId: 1, updatedAt: -1 }`
- `{ ownerId: 1, isFavorite: 1, updatedAt: -1 }`

No notebook page/content schemas exist yet (scheduled for later prompts).

## API Endpoints

All endpoints require authentication (`AuthGuard`). State-changing endpoints additionally enforce CSRF (`CsrfGuard`). Base path: `/api/notebooks`.

| Method   | Path                                    | Purpose                                                                                                                                                                                 |
| -------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/api/notebooks`                        | Create a notebook (independent or attached to an active owned topic)                                                                                                                    |
| `POST`   | `/api/notebooks/with-cover`             | Create a notebook and upload its cover image in one request (multipart field `cover`, max 5 MB; cleans up Cloudinary on DB failure)                                                     |
| `GET`    | `/api/notebooks`                        | Paginated list with filters (`topicId`, `independent`, `isFavorite`, `search`, `includeArchivedTopics`) and sort (`updated_desc`, `created_desc`, `opened_desc`, `title_asc`, `custom`) |
| `GET`    | `/api/notebooks/summary`                | Counts (`totalNotebooks`, `independentCount`, `favoriteCount`) + top 5 `recentlyOpened`                                                                                                 |
| `PATCH`  | `/api/notebooks/reorder`                | Reorder owned notebooks; rejects duplicate IDs (`400`) and unowned IDs (`404`)                                                                                                          |
| `GET`    | `/api/notebooks/:notebookId`            | Fetch notebook metadata and update `lastOpenedAt`                                                                                                                                       |
| `PATCH`  | `/api/notebooks/:notebookId`            | Update metadata, topic link, and preset cover options                                                                                                                                   |
| `PATCH`  | `/api/notebooks/:notebookId/favorite`   | Mark notebook as favorite (`isFavorite: true`)                                                                                                                                          |
| `PATCH`  | `/api/notebooks/:notebookId/unfavorite` | Unmark favorite (`isFavorite: false`)                                                                                                                                                   |
| `POST`   | `/api/notebooks/:notebookId/cover`      | Upload/replace custom cover image (multipart field `cover`, max 5 MB)                                                                                                                   |
| `DELETE` | `/api/notebooks/:notebookId/cover`      | Delete custom cover image and revert `coverType` to `'gradient'`                                                                                                                        |
| `DELETE` | `/api/notebooks/:notebookId`            | Permanently delete notebook and clean up its Cloudinary cover asset                                                                                                                     |

## Topic Relationship, Archiving & Cascade Deletion

- **Ownership validation**: Linking or moving a notebook to a `topicId` checks that the topic exists and belongs to the authenticated user (`404` otherwise).
- **Archived topics**:
  - Linking a notebook to an archived topic is rejected (`400`).
  - Archiving a topic preserves all associated notebooks without deleting them.
  - Default `GET /api/notebooks` and `GET /api/notebooks/summary` hide notebooks belonging to archived topics. Pass `includeArchivedTopics=true` (or filter by an explicit `topicId` on the topic detail page) to view them.
  - Restoring the topic restores normal visibility.
- **Topic deletion cascade**:
  - `TopicsService.remove()` deletes only notebooks owned by the authenticated user associated with the deleted topic, then deletes the topic itself inside a MongoDB transaction (`session.withTransaction`).
  - On standalone deployments that return transaction-unsupported errors (e.g., error code `20`), it safely falls back to owner-scoped non-transactional deletion in the same order (notebooks first, then topic).
  - Cloudinary cover assets are deleted **after** the database deletion succeeds, never risking orphaned references if the DB write rolls back.

## Cover Storage Lifecycle

- Reuses `MEDIA_STORAGE` (`CloudinaryService.uploadCover()`, folder `souvenir/notebook-covers`, transform `c_fill,w_900,h_1200,f_auto,q_auto`).
- Validates MIME type (`image/jpeg`, `image/png`, `image/webp`), file size (≤ 5 MB), and binary magic bytes via `validateAvatarFile()`.
- Replaces previous Cloudinary assets **only after** the new `coverImageUrl` and `coverImagePublicId` persist in MongoDB.
- Failed uploads leave the previous cover untouched.
- If a DB update fails after Cloudinary upload succeeds, the newly uploaded asset is deleted best-effort.
- Client payloads cannot submit arbitrary remote image URLs (`coverImageUrl` is not accepted in create/update DTOs).

## Frontend Routes & UX

- `/notebooks` — All notebooks (search, topic filter, favorites filter, archived-topic toggle, sort, grid/list toggle, drag-and-drop & keyboard reordering, pagination, single-request custom-cover creation via `POST /api/notebooks/with-cover`).
- `/notebooks/independent` — Standalone notebooks (`topicId: null`).
- `/favorites` — Favorite notebooks with optimistic unfavorite and rollback on error.
- `/notebooks/[notebookId]` — Metadata overview, cover display, favorite/edit/delete actions, and editor-coming-soon empty state.
- `/topics/[topicId]` — Displays associated notebooks, notebook count, and a `Create Notebook` button preselecting the topic (disabled while archived).
- `/dashboard` — Live `totalNotebooks`, `independentCount`, `favoriteCount`, and `recentlyOpened` list alongside existing topic metrics.

Confirmation rules:

- **Create**: saves immediately (no redundant confirmation).
- **Edit metadata**: mandatory confirmation dialog before saving changes.
- **Delete**: mandatory confirmation dialog explaining permanent deletion of the notebook, cover image, and future pages/content.

## Verification

```bash
pnpm --filter @souvenir/backend test
pnpm --filter @souvenir/frontend test
pnpm typecheck && pnpm lint && pnpm build && pnpm format:check
pnpm security:check-frontend-bundle
```
