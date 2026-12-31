# Authentication and Authorization

1. **HTTP-only JWT Cookies**:
   - `souvenir_access_token` (HTTP-only), `souvenir_refresh_token` (HTTP-only, scoped to `/api/auth`), and `souvenir_csrf_token` (also exposed via `X-CSRF-Token` response header for cross-origin Vercel → Railway clients).
   - In production cross-origin deployments, configure `COOKIE_SAME_SITE=none`, `COOKIE_SECURE=true`, and `TRUST_PROXY=true`.
2. **Refresh Token Reuse Detection**:
   - `SessionService.rotateRefreshToken` atomically rotates tokens and revokes the session (`refresh_token_reuse`) if a previously rotated token is replayed.
3. **CSRF Protection**:
   - `CsrfGuard` validates double-submit `X-CSRF-Token` header + `Origin`/`Referer` against `security.corsOrigins`.
4. **IDOR Prevention**:
   - Every topic, notebook, page, page version, page object, reusable block, asset, search query, and AI conversation/plan MUST verify `ownerId === currentUser.id`.
   - Never expose another user's existence or resource metadata.
5. **Logout Draft Protection**:
   - Logout MUST preserve unsynchronized/conflict IndexedDB page & canvas drafts isolated by `userId` and MUST NOT expose User A's drafts to User B.
