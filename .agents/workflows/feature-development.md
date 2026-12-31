# Feature Development Workflow

1. **Inspect existing architecture**: Read relevant `docs/*.md`, backend `modules/`, and frontend `features/` before designing.
2. **Backend first (or in parallel)**:
   - Define/update Mongoose schemas and compound indexes.
   - Add DTOs with strict `class-validator` rules and Swagger decorators.
   - Implement service logic with `ownerId` scoping, concurrency checks, and `AppException` error codes.
   - Expose thin controller routes with `AuthGuard` and `CsrfGuard`.
3. **Frontend integration**:
   - Add Zod schemas, TypeScript types, and `apiRequest` client functions under `src/features/<name>/`.
   - Build responsive, accessible UI components with loading, empty, and error states.
4. **Tests & verification**:
   - Add backend Jest tests (`*.spec.ts`) and frontend Node tests (`*.test.mjs`).
   - Run `pnpm format:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `pnpm security:check-frontend-bundle`.
   - Verify live UI flows in a browser when applicable.
