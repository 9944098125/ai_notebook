# Souvenir Authenticated Shell, Dashboard & Onboarding

This guide documents the authenticated application shell, navigation, customizable dashboard, and onboarding flow introduced in **Prompt 5**.

## 1. Authenticated Routes

All routes under `src/app/(protected)/` are protected by both `src/proxy.ts` (edge HTTP `307` redirect when no session marker cookies exist) and `src/app/(protected)/layout.tsx` (wraps pages in `WorkspaceProvider` + `WorkspaceShell`).

| Route                    | Status      | Purpose                                                                              |
| ------------------------ | ----------- | ------------------------------------------------------------------------------------ |
| `/dashboard`             | Active      | Personalized welcome, honest zero-state overview, customizable layout, onboarding    |
| `/topics`                | Placeholder | Reserved for Topics module                                                           |
| `/notebooks`             | Placeholder | Reserved for All Notebooks                                                           |
| `/notebooks/independent` | Placeholder | Reserved for Independent Notebooks                                                   |
| `/favorites`             | Placeholder | Reserved for starred topics/notebooks                                                |
| `/notifications`         | Placeholder | Reserved for Prompt 16 notifications feed                                            |
| `/analytics`             | Placeholder | Reserved for study/activity analytics                                                |
| `/settings`              | Active      | Reuses `SettingsShell` (supports `?section=profile`, `?section=notifications`, etc.) |
| `/account`               | Active      | Alias reusing `SettingsShell` for backward compatibility                             |

## 2. Navigation Architecture

- **Top bar** (`src/components/layout/workspace-shell.tsx`): mobile drawer button, Souvenir brand mark, visual global search trigger (Prompt 16 preview dialog), notification bell popover (Prompt 16 preview), theme toggle integrated with `updatePreferences({ appearance: { theme } })`, and user avatar dropdown (**Profile**, **Settings**, **Logout**).
- **Collapsible sidebar** (`src/config/navigation.ts`): 8 typed destinations with Lucide icons, active route indicator (`aria-current="page"`), tooltips when collapsed, smooth width transition, and mobile slide-over drawer with Escape support.
- Sidebar collapse preference persists locally in `useUiStore` (`souvenir-sidebar-collapsed`).

## 3. State Ownership

- **Server-owned data (`WorkspaceProvider`)**: loads `/api/users/me` and `/api/users/me/preferences` once per authenticated shell mount and serves as the single source of truth for profile and preferences across all workspace routes.
- **UI-only Zustand stores**:
  - `src/stores/ui.store.ts` (drawer open + sidebar collapsed)
  - `src/features/dashboard/dashboard.store.ts` (transient draft layout while customizing)
  - `src/features/onboarding/onboarding.store.ts` (transient modal open state + active step index)

## 4. Dashboard Customization & Preferences Schema

Extended `UserPreferences` (stored on the `users` collection, validated on backend and merged with defaults for existing users):

- `dashboard.sectionOrder`: exact permutation of `['overview', 'recent_notebooks', 'topic_progress', 'quick_actions', 'getting_started']`. Duplicate, missing, or unknown IDs are rejected with HTTP `400`.
- `dashboard.hiddenSections`: unique subset of supported section IDs.
- Users can toggle visibility, reorder via accessible Up/Down buttons or drag-and-drop, restore defaults, cancel, or save via `PATCH /api/users/me/preferences` (dot-notation partial update so unrelated settings stay intact).

## 5. Onboarding Flow

- 6-step guided modal (`src/features/onboarding/components/onboarding-modal.tsx`): Welcome, Core purpose, First topic preview (`/topics`), Organizing notebooks, AI assistant preview, Finish.
- Stored in `preferences.onboarding`:
  - `status`: `'not_started' | 'in_progress' | 'completed' | 'skipped'`
  - `currentStep`: integer `0..5`
  - `completedAt`: ISO timestamp or `null`
- Auto-opens once for `not_started` and `in_progress` users; never auto-opens for `completed` or `skipped` users. Closing or pressing `Escape` saves `in_progress` + `currentStep` so users can resume from the Dashboard header or Getting Started card.

## 6. Testing Commands

```bash
pnpm test                              # Run all backend & frontend unit tests
pnpm --filter @souvenir/frontend test  # Includes workspace.test.mjs
pnpm --filter @souvenir/backend test   # Includes extended dashboard/onboarding pref tests
```
