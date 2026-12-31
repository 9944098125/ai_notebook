# Data Validation and Sanitization

1. **Backend DTOs**: Every controller body, query, and param DTO uses `class-validator` + `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`. Validate MongoDB IDs with `Types.ObjectId.isValid(...)` before querying.
2. **Tiptap Document Validation**: `validatePageDocument` (`apps/backend/src/modules/pages/page-document.validator.ts`) validates structured JSON document version, node types, task lists, tables, and embedded asset IDs before persistence.
3. **Canvas Object Validation**: `PageObjectsService` validates discriminated object types (`image`, `ink`, `shape`, `text`), canonical millimetre coordinates, bounds, and z-index.
4. **AI Output Validation**:
   - `validateStructuredAiOutput` strips null bytes, enforces allowlists (`GLOBAL_AI_ACTION_TYPES`, `ALLOWED_PAGE_EDIT_OPS`), bounds lengths/counts, and sanitizes Mermaid diagrams (`sanitizeMermaidDiagram` blocks `<script>`, `<iframe>`, `javascript:`, inline `on*=` handlers).
   - `ResponseRenderer` never uses `dangerouslySetInnerHTML` and sanitizes accidental raw JSON fallback strings.
5. **Uploads**: Verify magic-byte file signatures (`asset-validation.util.ts`) in addition to `Content-Type` and file extension.
