# Performance Standards

1. **Database queries**:
   - Always use `.select(...)` projections on list queries (never return full Tiptap `document` JSON or large `ink` stroke arrays when listing summaries).
   - Paginate collections with bounded `limit` values and use `.lean()` for read-only projections.
   - Add compound indexes matching query + sort predicates.
2. **Frontend rendering & bundles**:
   - Prefer Server Components for static/shell structure; avoid importing heavy editor/canvas libraries into non-notebook routes.
   - Use per-page `EditorState` caching and debounced `PageSaveCoordinator` / `CanvasSaveCoordinator` batching so typing/drawing never triggers a request per keystroke or pointer event.
   - Keep `AI_MAX_CONTEXT_CHARS` (`24,000`) and snapshot throttling (`PAGE_VERSION_AUTO_INTERVAL_MS`) intact to avoid unbounded payloads.
3. **In-memory state**: Avoid unbounded in-memory caches/maps on the backend; note that process-local rate limiters do not share state across multiple Railway replicas without an external store.
4. **Measurement**: Measure build/bundle/query impact before claiming performance improvements.
