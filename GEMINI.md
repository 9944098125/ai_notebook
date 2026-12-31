# GEMINI.md — Souvenir Agent Instructions

Follow all rules in [AGENTS.md](./AGENTS.md), [REPO_RULES.md](./REPO_RULES.md), and [`.agents/AGENT_RULES.md`](./.agents/AGENT_RULES.md).

## Quick Operational Summary

- **Project**: Souvenir — AI-powered digital notebook & productivity workspace.
- **Workspace**: `pnpm` monorepo with `apps/frontend` (`http://localhost:3000`) and `apps/backend` (`http://localhost:5050/api`, Swagger at `/api/docs`). No Docker.
- **Stack**:
  - Frontend: Next.js App Router, React, TypeScript strict, Tailwind CSS v4, shadcn/ui, Radix UI, Motion, `lucide-react`, Zustand, React Hook Form, Zod, Tiptap / ProseMirror readiness.
  - Backend: NestJS, TypeScript strict, MongoDB Atlas, Mongoose, REST API, Swagger/OpenAPI, Zod env validation, `helmet`, structured logging, centralized exception filter, request correlation IDs, graceful shutdown.
- **Security & Env Rules**:
  - Public env vars (`NEXT_PUBLIC_*`) live in `apps/frontend/.env` and are validated in `apps/frontend/src/config/env.ts`.
  - Private env vars live in `apps/backend/.env` and are validated in `apps/backend/src/config/env.schema.ts`.
  - Never print secret values, never commit `.env` or `inputs.txt`, never modify `inputs.txt`, and never put secrets in `NEXT_PUBLIC_*`.
- **Engineering Discipline**:
  - Feature-first layout (`features/` and `modules/`), external providers in `integrations/`.
  - No `any`, no dead code, no premature shared packages, no empty feature modules.
  - Always verify each phase with `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check`, and `pnpm security:check-frontend-bundle`. Clearly separate Passed / Failed / Blocked / Not tested.
