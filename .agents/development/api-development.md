# API Development Standards

1. **Prefix & Docs**: All backend routes use the global `/api` prefix and Swagger/OpenAPI decorators (`@ApiTags`, `@ApiOperation`, `@ApiBearerAuth`) served at `/api/docs`.
2. **HTTP status codes**:
   - `200 OK` / `201 Created` for reads and creations.
   - `400 Bad Request` (`VALIDATION_ERROR`) for malformed IDs, invalid inputs, or expired plans.
   - `401 Unauthorized` (`UNAUTHENTICATED`) for missing/invalid/expired sessions.
   - `403 Forbidden` (`FORBIDDEN`, `AI_DISABLED`) for scope violations, CSRF failures, or disabled AI privacy.
   - `404 Not Found` (`NOT_FOUND`) for missing or non-owned resources (avoid leaking existence across users).
   - `409 Conflict` (`CONFLICT`, `DUPLICATE_RESOURCE`) for revision mismatches, duplicate emails/phones, or already-cancelled plans.
   - `429 Too Many Requests` (`RATE_LIMIT_EXCEEDED`) for rate limits.
   - `503 Service Unavailable` (`DATABASE_UNAVAILABLE` / upstream unavailable) when MongoDB or an external provider is unreachable.
3. **Frontend API client**: All browser API calls MUST use `apiRequest` (or `getActiveCsrfToken()` for binary/SSE fetches) in `src/lib/api-client.ts` so `credentials: 'include'`, `X-CSRF-Token`, and 401 refresh retry work consistently in both local and cross-origin deployments.
4. **Cross-origin headers**: Keep `X-CSRF-Token` and `X-Request-Id` in CORS `exposedHeaders` and `allowedHeaders`.
