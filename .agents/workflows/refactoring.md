# Refactoring Workflow

1. **Establish baseline**: Run `pnpm test`, `pnpm typecheck`, and `pnpm lint` before changing code.
2. **Preserve contracts**: Keep public API endpoints, response DTOs, persisted MongoDB field shapes, and editor/save coordinator semantics backward-compatible.
3. **Localize changes**: Extract cohesive helpers or unify duplicated logic within the affected module/feature without sweeping unrelated files.
4. **Verify**: Confirm all baseline tests pass alongside any new tests, and inspect the diff for unintended behavior changes.
