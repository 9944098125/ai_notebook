# Deployment and Release Workflow

Souvenir deploys `apps/frontend` to **Vercel** and `apps/backend` to **Railway** (MongoDB Atlas + Cloudinary + OpenRouter + OpenAI + SMTP).

## 1. Pre-Release Checklist

1. Run `.husky/pre-commit` or `pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm security:check-frontend-bundle`.
2. Confirm any new environment variables exist in `.env.example` with safe placeholders.

## 2. Production Configuration

- **Railway (`apps/backend`)**:
  - `NODE_ENV=production`
  - `CORS_ORIGINS` (or `CORS_ORIGIN`) set to exact `https://` frontend URL(s) (no `*`)
  - `FRONTEND_URL` matching the Vercel origin
  - `COOKIE_SAME_SITE=none`, `COOKIE_SECURE=true`, `TRUST_PROXY=true` for cross-origin Vercel → Railway cookies
  - Non-placeholder `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET` (min 32 chars)
- **Vercel (`apps/frontend`)**:
  - `NEXT_PUBLIC_API_URL` pointing to `https://<railway-host>/api`
  - `NEXT_PUBLIC_APP_URL` pointing to `https://<vercel-host>`

## 3. Rollback & Migration Safety

- Never run destructive database migrations without a backward-compatible fallback or backup plan.
- If a release fails health checks (`/api/health/live`, `/api/health`) or auth/CORS flows, roll back the deployment and inspect structured logs without printing secrets.
