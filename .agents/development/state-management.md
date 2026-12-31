# State Management Rules

1. **Auth & Workspace Context**:
   - `WorkspaceProvider` (`src/features/workspace/workspace-provider.tsx`) is the single source of truth for the authenticated `user` and `preferences`.
   - `useAuthStore` (`src/features/auth/auth.store.ts`) holds in-memory session state and MUST NOT persist auth tokens (`accessToken` / `refreshToken`) to `localStorage`, `sessionStorage`, or `IndexedDB`. (Remembered login form convenience fields in `LoginForm` are strictly limited to explicit user opt-in via `"Save my login info"`.)
2. **UI State**: `useUiStore` (`src/stores/ui.store.ts`) manages UI preferences (such as sidebar collapsed state).
3. **Notebook Editor & Canvas Persistence**:
   - Rich-text state is managed per page by Tiptap v3 + `PageSaveCoordinator` + `IndexedDbDraftStore` (`src/features/pages/persistence/`).
   - Positioned objects (images, ink, shapes) are managed by `CanvasSaveCoordinator` + `IndexedDbCanvasDraftStore`.
   - Agents MUST NOT introduce a competing server-state cache or bypass these coordinators.
4. **Optimistic Updates**: Update `WorkspaceProvider` preferences (e.g., AI privacy toggle) only **after** `PATCH /api/users/me/preferences` succeeds; on failure, preserve prior state and display an error.
