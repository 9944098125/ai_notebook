# Production Readiness Standards

Before marking a milestone ready for release:

1. **All monorepo checks pass**:
   - `pnpm format:check`
   - `pnpm typecheck`
   - `pnpm lint`
   - `pnpm test`
   - `pnpm build`
   - `pnpm security:check-frontend-bundle`
2. **Environment validation**: All new env vars are documented in `.env.example` with safe placeholders and validated in `apps/backend/src/config/env.schema.ts` or `apps/frontend/src/config/env.ts`.
3. **Cross-origin compatibility**: Auth cookies, `X-CSRF-Token` exposure, `CORS_ORIGINS`/`CORS_ORIGIN`, `proxy.ts`, and `(protected)/layout.tsx` work for both local same-site and deployed cross-origin (Vercel → Railway) setups.
4. **Health & graceful shutdown**: `/api/health/live` and `/api/health` remain accurate and `DatabaseModule` closes cleanly on `SIGTERM`.
5. **No test artifacts**: No temporary test accounts, debug logs, or uncommitted `.env` changes remain in the repository.
