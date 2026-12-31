# Souvenir Topic Management

This guide covers the Topic Management domain introduced in **Prompt 6**.

## 1. Data Model (`topics` collection)

Defined in `apps/backend/src/modules/topics/schemas/topic.schema.ts`:

- `ownerId` (`ObjectId` ref `User`, required, indexed)
- `title` (string, required, trimmed, max `120`)
- `description` (string, trimmed, default `""`, max `1000`)
- `status` (`not_started` | `in_progress` | `completed`, default `not_started`)
- `startDate` (`Date`, required)
- `targetDate` (`Date | null`, must be `>= startDate` when set)
- `completedAt` (`Date | null`, auto-set on transition to `completed`, cleared when reopened)
- `tags` (`string[]`, normalized lowercase/trimmed/deduped, max `12`, each max `32` chars)
- `icon` (`folder` | `book` | `flask` | `code` | `calculator` | `globe` | `palette` | `briefcase` | `heart` | `star`)
- `color` (`sage` | `indigo` | `amber` | `rose` | `slate` | `teal` | `violet` | `emerald`)
- `isArchived` (`boolean`, default `false`)
- `sortOrder` (`number`, default `0`)
- `createdAt`, `updatedAt` (Mongoose timestamps)

Compound indexes support owner-scoped filtering, deterministic pagination, and sorting:
`{ ownerId, isArchived, sortOrder, _id }`, `{ ownerId, isArchived, updatedAt, _id }`, `{ ownerId, isArchived, createdAt, _id }`, `{ ownerId, isArchived, status }`, `{ ownerId, title, _id }`, `{ ownerId, tags }`.

## 2. API Endpoints (`/api/topics`)

All routes require `AuthGuard`; all mutations require `CsrfGuard`. Every query and mutation scopes strictly to `ownerId`.

| Method   | Path                           | Purpose                                                                                                  |
| -------- | ------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `POST`   | `/api/topics`                  | Create a new topic                                                                                       |
| `GET`    | `/api/topics`                  | List topics (`status`, `isArchived`, `search`, `tags`, `sort`, `page`, `limit`)                          |
| `GET`    | `/api/topics/summary`          | Dashboard counts (`totalActive`, `notStarted`, `inProgress`, `completed`, `archived`, `recentlyUpdated`) |
| `PATCH`  | `/api/topics/reorder`          | Persist custom `sortOrder` for an ordered list of owned topic IDs                                        |
| `GET`    | `/api/topics/:topicId`         | Retrieve a single topic (returns `404` if missing or owned by another user)                              |
| `PATCH`  | `/api/topics/:topicId`         | Update a topic (active or archived; manages `completedAt` on status changes)                             |
| `PATCH`  | `/api/topics/:topicId/archive` | Archive without deleting data                                                                            |
| `PATCH`  | `/api/topics/:topicId/restore` | Restore archived topic back to active list                                                               |
| `DELETE` | `/api/topics/:topicId`         | Permanently delete topic (no Trash/soft delete)                                                          |

## 3. Archive & Deletion Behavior

- **Archive**: hides the topic from default active listings while keeping it editable and restorable.
- **Permanent Delete**: removes the topic document immediately with no recovery Trash. `TopicsService.deleteAssociatedResources()` is reserved as the extension point for future cascading notebook/page deletion once those modules exist.

## 4. Frontend Feature Architecture

Located under `apps/frontend/src/features/topics/`:

- `/topics` (`TopicsListView`): debounced search, status filter chips, tag filter, archive toggle, sort selector, pagination, loading skeleton, error retry, empty states, Create/Edit right-side drawer (`TopicDrawer`), archive/restore, permanent delete confirmation dialog.
- `/topics/[topicId]` (`TopicDetailView`): full metadata, dates formatted with saved regional preferences, tags, Edit/Archive/Restore/Delete actions, and an empty state explaining notebooks arrive in a future phase.
- `/dashboard`: integrates real `GET /api/topics/summary` metrics and progress bar while preserving honest zero states for notebooks.

## 5. Testing Commands

```bash
pnpm --filter @souvenir/backend test    # Includes topics.service.spec.ts
pnpm --filter @souvenir/frontend test   # Includes topics.test.mjs
```
