# Error Handling Standards

1. **Backend exceptions**: Throw `AppException(code, message, statusCode)` using `ApiErrorCode` from `src/common/exceptions/error-codes.ts`. `AllExceptionsFilter` formats all HTTP and Mongoose errors uniformly with `requestId`, `timestamp`, `path`, `code`, and `message`.
2. **Never leak internals**: Never expose stack traces, MongoDB connection URIs, Mongoose internal errors, or third-party API keys in HTTP responses or logs.
3. **Frontend error handling**:
   - Catch `ApiClientError` in forms, drawers, and coordinators; surface user-friendly messages via `role="alert"` or inline banners.
   - Never silently swallow errors in `try/catch/finally` blocks without updating error state or preserving local drafts.
4. **Save & recovery errors**:
   - Transient network/5xx errors trigger bounded exponential backoff in `PageSaveCoordinator` / `CanvasSaveCoordinator`.
   - Permanent 4xx errors stop retries immediately and preserve the local IndexedDB draft.
   - `409 CONFLICT` transitions the page to conflict state (`Keep Local` / `Keep Server`) without overwriting user work.
5. **AI & audio errors**: If an AI mutation or save fails, MUST NOT report success; show the actual error and preserve unsaved content.
