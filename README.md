# Souvenir

**Souvenir** is an AI-powered digital notebook and productivity application. This repository contains the Phase 1 monorepo foundation: a strict-TypeScript **pnpm** workspace housing a Next.js App Router frontend and a NestJS REST API backend.

> **Status:** Foundation, authentication, account settings, workspace shell, topic management, notebook management, and notebook pages complete (Prompts 1–8). Editor canvas, drawing, and AI features will be built in subsequent phases.

## Technology Stack

- **Monorepo**: `pnpm` workspaces (no Docker required for local development)
- **Frontend (`apps/frontend`)**: Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, shadcn/ui + Radix UI, Motion, `lucide-react`, Zustand, React Hook Form, Zod, `next-themes`, Tiptap / ProseMirror packages ready for editor phase
- **Backend (`apps/backend`)**: NestJS 12, TypeScript (strict), MongoDB Atlas, Mongoose 9, REST API (`/api`), Swagger/OpenAPI (`/api/docs`), Zod env validation, `helmet`, structured JSON logging, request correlation IDs, graceful shutdown

## Repository Structure

```text
souvenir/
├── apps/
│   ├── frontend/          # Next.js App Router application (http://localhost:3000)
│   └── backend/           # NestJS REST API (http://localhost:5050/api)
├── tools/                 # Repo utility scripts (e.g. frontend bundle secret scanner)
├── docs/                  # Architecture documentation
├── AGENTS.md
├── CODEX.md
├── GEMINI.md
├── REPO_RULES.md
├── package.json
├── pnpm-workspace.yaml
└── pnpm-lock.yaml
```

See [docs/architecture.md](./docs/architecture.md), [docs/backend.md](./docs/backend.md), [docs/auth.md](./docs/auth.md), [docs/profile-settings.md](./docs/profile-settings.md), [docs/workspace-shell.md](./docs/workspace-shell.md), [docs/topics.md](./docs/topics.md), [docs/notebooks.md](./docs/notebooks.md), and [docs/pages.md](./docs/pages.md).

## Local Development Prerequisites

- **Node.js**: `>= 20.19.0` (verified on `v26.15.0`)
- **pnpm**: `>= 10.0.0` (workspace configured for `pnpm@12.18.0`)
  - Install globally if missing: `npm install -g pnpm`
- **Database**: MongoDB Atlas cluster URI configured in `apps/backend/.env`

## Getting Started

1. **Install dependencies**

   ```bash
   pnpm install
   ```

2. **Configure environment files**

   - Frontend public configuration: `apps/frontend/.env` (template: `apps/frontend/.env.example`)
   - Backend private configuration: `apps/backend/.env` (template: `apps/backend/.env.example`)
   - Never commit `.env` files or root `inputs.txt`.
   - Local development defaults match `inputs.txt`:
     - Frontend: `http://localhost:3000`
     - Backend API: `http://localhost:5050/api`
     - Swagger Docs: `http://localhost:5050/api/docs`

3. **Start development servers**

   ```bash
   pnpm dev            # Run frontend and backend together
   pnpm dev:frontend   # Frontend only (http://localhost:3000)
   pnpm dev:backend    # Backend only (http://localhost:5050/api)
   ```

## Scripts

| Command                               | Description                                         |
| ------------------------------------- | --------------------------------------------------- |
| `pnpm dev`                            | Start both frontend and backend in dev mode         |
| `pnpm dev:frontend`                   | Start Next.js frontend dev server                   |
| `pnpm dev:backend`                    | Start NestJS backend dev server (watch mode)        |
| `pnpm build`                          | Build both applications for production              |
| `pnpm build:frontend`                 | Build frontend only                                 |
| `pnpm build:backend`                  | Build backend only                                  |
| `pnpm lint`                           | Run ESLint across both applications                 |
| `pnpm typecheck`                      | Run TypeScript strict type checks across workspaces |
| `pnpm test`                           | Run unit tests across workspaces                    |
| `pnpm format`                         | Format codebase with Prettier                       |
| `pnpm format:check`                   | Verify Prettier formatting                          |
| `pnpm security:check-frontend-bundle` | Scan `.next/static` for leaked backend env secrets  |

## Health & API Documentation

- **Liveness**: `GET http://localhost:5050/api/health/live` (process alive)
- **Readiness & DB**: `GET http://localhost:5050/api/health` (`200` when MongoDB connected, `503` when degraded; never exposes URIs or credentials)
- **Swagger UI**: `http://localhost:5050/api/docs`

## Security Notes

- Only `NEXT_PUBLIC_*` variables belong in `apps/frontend/.env`.
- Backend env validation (`apps/backend/src/config/env.schema.ts`) never prints secret values in errors.
- Before implementing authentication or deploying to production, replace the placeholder `COOKIE_SECRET` value in `apps/backend/.env` with a strong random secret (32+ characters).
- Run `pnpm security:check-frontend-bundle` after production frontend builds.
