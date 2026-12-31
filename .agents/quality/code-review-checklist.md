# Code Review Checklist

Before completing any task, verify:

- [ ] **Scope**: Diff contains only changes needed for the request; no unrelated edits or dead code.
- [ ] **Types**: Zero `any`, zero `@ts-ignore`, strict null/index checks satisfied.
- [ ] **Boundaries**: Frontend stays decoupled from backend; controllers stay thin; external APIs live in `integrations/`.
- [ ] **Security**: Auth, CSRF, `ownerId` scoping, DTO validation (`whitelist`/`forbidNonWhitelisted`), AI privacy (`AI_DISABLED`), and secret hygiene intact.
- [ ] **Editor & Persistence**: Tiptap v3, `PageSaveCoordinator`, `CanvasSaveCoordinator`, IndexedDB drafts, `expectedRevision`, `PageVersionsService`, and `SearchIndexingService` preserved.
- [ ] **UX & A11y**: Loading/empty/error states handled; keyboard navigation and accessible labels present; zero horizontal overflow on desktop/tablet/mobile.
- [ ] **Checks**: `pnpm format:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `pnpm security:check-frontend-bundle` all passed after final edit.
