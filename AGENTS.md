# AGENTS.md — Souvenir Engineering Instructions

This file defines mandatory conventions for all AI coding agents working in the **Souvenir** repository.

> Detailed domain, security, editor, and workflow rules are maintained in [`.agents/AGENT_RULES.md`](./.agents/AGENT_RULES.md) (indexed in [`.agents/README.md`](./.agents/README.md)).

## 1. Project Overview

**Souvenir** is an AI-powered digital notebook and productivity application structured as a clean, strict-TypeScript **pnpm** monorepo with completely separated frontend and backend applications.

## 2. Technology Stack

- **Monorepo**: `pnpm` workspaces (single root `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`). No Docker/Docker Compose in local development.
- **Frontend (`apps/frontend`)**: Next.js App Router, React, TypeScript (strict), Tailwind CSS v4, shadcn/ui, Radix UI, Motion, `lucide-react`, Zustand, React Hook Form, Zod, `next-themes`, Tiptap / ProseMirror readiness.
- **Backend (`apps/backend`)**: NestJS, TypeScript (strict), MongoDB Atlas, Mongoose, REST API (`/api`), Swagger/OpenAPI (`/api/docs`), Zod env validation, `helmet`, structured JSON logging, centralized exception filtering, graceful shutdown.

## 3. Repository Architecture

- `apps/frontend/src/`:
  - `app/`: Thin App Router routes, layouts, loading/error/not-found boundaries.
  - `components/ui/`: Reusable shadcn/ui & Radix primitives.
  - `components/layout/`: Application shell and structural layout components.
  - `components/shared/`: Cross-feature reusable components (theme provider, motion wrappers).
  - `features/`: Feature-scoped components, hooks, schemas, API clients, and stores.
  - `hooks/`, `lib/`, `stores/`, `styles/`, `types/`, `config/`.
- `apps/backend/src/`:
  - `common/`: Shared decorators, filters, guards, interceptors, middleware, pipes, constants, utils.
  - `config/`: Global `@nestjs/config` wrapper, Zod schema (`env.schema.ts`), typed config factory.
  - `database/`: MongoDB/Mongoose connection module.
  - `modules/`: Domain feature modules (do not create empty placeholder modules).
  - `integrations/`: External provider adapters (OpenRouter, OpenAI Speech, Cloudinary, SMTP).
  - `jobs/`: Background job processors when introduced.
  - `health/`: Liveness (`/api/health/live`) and readiness (`/api/health`) endpoints.
- `tools/`: Repository utility scripts (e.g., `check-secrets.mjs`).
- `docs/`: Architecture and technical reference documentation.

## 4. Environment Configuration

- Frontend reads **only** browser-safe `NEXT_PUBLIC_*` variables from `apps/frontend/.env`, accessed exclusively through `apps/frontend/src/config/env.ts`.
- Backend reads server-side variables from `apps/backend/.env`, validated on boot by `apps/backend/src/config/env.schema.ts` and exposed through `ConfigService`.
- `.env` and `inputs.txt` are gitignored. Never commit them, modify `inputs.txt`, or print secret values.
- Maintain `.env.example` files with safe placeholders whenever new variables are added.

## 5. Security Rules

1. Never prefix secrets with `NEXT_PUBLIC_` or import backend config into frontend code.
2. Never log credentials, tokens, cookies, API keys, or MongoDB URIs.
3. Keep CORS explicit, request body size limits enforced, security headers enabled, and validation strict (`whitelist: true`, `forbidNonWhitelisted: true`).
4. Run `pnpm security:check-frontend-bundle` after production frontend builds.
5. Never expose internal stack traces or database connection details in HTTP responses.

## 6. Coding Standards

- TypeScript strict mode (`strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`).
- Zero unjustified `any` types (`@typescript-eslint/no-explicit-any: error`).
- Keep functions small, cohesive, and explicit.
- Prefer direct, minimal code over speculative abstractions or shared packages without real reuse.
- Format with Prettier (`.prettierrc`); respect `.editorconfig`.

## 7. Feature-Based Architecture & Boundaries

- Keep frontend and backend fully separated.
- Organize business logic by feature (`features/<name>` on frontend, `modules/<name>` on backend).
- Isolate third-party SDK calls inside `apps/backend/src/integrations/`.
- Do not scaffold empty modules or unrequested product features ahead of their phase.

## 8. Development Commands

```bash
pnpm dev                          # Run frontend (3000) and backend (5050)
pnpm dev:frontend                 # Run Next.js dev server
pnpm dev:backend                  # Run NestJS watch server
pnpm build                        # Build all workspace packages
pnpm lint                         # Lint all workspace packages
pnpm typecheck                    # Type-check all workspace packages
pnpm test                         # Run unit tests across workspaces
pnpm format                       # Format repository with Prettier
pnpm format:check                 # Verify Prettier formatting
pnpm security:check-frontend-bundle # Scan built frontend assets for backend secrets
```

## 9. Testing & Verification Requirement

Every implementation phase must be verified before finishing:

- Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm format:check`.
- Run `pnpm security:check-frontend-bundle` when frontend code or env config changes.
- Verify runtime endpoints and UI behavior directly when applicable.
- Never claim a check passed unless it was actually executed; clearly distinguish Passed, Failed, Blocked, and Not tested.
