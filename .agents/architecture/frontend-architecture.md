# Frontend Architecture (`apps/frontend`)

## 1. Directory Responsibilities

- `src/app/`: Thin App Router routes, layouts, loading/error/not-found boundaries.
  - `(auth)/`: Public authentication routes (`/login`, `/register`, `/forgot-password`, `/reset-password`).
  - `(protected)/`: Authenticated workspace routes (`/dashboard`, `/topics`, `/notebooks`, `/favorites`, `/notifications`, `/analytics`, `/settings`, `/account`) wrapped by `ProtectedLayout`, `WorkspaceProvider`, and `WorkspaceShell`.
- `src/components/ui/`: Reusable shadcn/ui & Radix primitives (`Button`, `Input`, `Select`, `ConfirmDialog`, `Tooltip`, etc.).
- `src/components/layout/`: Application shell (`WorkspaceShell` with fixed top navbar, collapsible sidebar, Global Search, and Global AI Assistant popup).
- `src/components/shared/`: Cross-feature providers and wrappers (`ThemeProvider`).
- `src/features/<name>/`: Feature-scoped components, hooks, `api.ts`, `schemas.ts`, `types.ts`, `utils.ts`, and `*.test.mjs` unit tests (`auth`, `assets`, `assistant`, `dashboard`, `notebooks`, `onboarding`, `pages`, `reusable-blocks`, `search`, `settings`, `topics`, `workspace`).
- `src/config/env.ts`: Sole Zod-validated entry point for `NEXT_PUBLIC_*` variables.
- `src/lib/api-client.ts`: Centralized `fetch` wrapper handling `credentials: 'include'`, `X-CSRF-Token` capture/replay, automatic 401 token refresh, and typed `ApiClientError`.
- `src/proxy.ts`: Next.js edge proxy that skips cookie-presence redirects when `NEXT_PUBLIC_API_URL` is cross-origin.

## 2. Cross-Origin Deployment Contract

When Vercel (`FRONTEND_URL`) and Railway (`NEXT_PUBLIC_API_URL`) are on different origins:

- `src/proxy.ts` and `src/app/(protected)/layout.tsx` MUST NOT redirect solely because API-origin cookies are absent on the frontend origin.
- `WorkspaceProvider` MUST verify the session client-side via `/api/users/me` with `credentials: 'include'`.
