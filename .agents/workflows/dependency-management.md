# Dependency Management Workflow

1. **Use `pnpm` exclusively**: Never create `package-lock.json` or `yarn.lock`, and never edit `pnpm-lock.yaml` manually.
2. **Prefer existing packages**: Before adding any dependency, check `apps/frontend/package.json` and `apps/backend/package.json` to see if existing libraries already cover the need.
3. **Evaluate before installing**: Check maintenance, TypeScript support, security advisories, and bundle/runtime impact.
4. **Major upgrades**: MUST NOT upgrade major framework, database, or editor versions (`next`, `react`, `@nestjs/*`, `mongoose`, `@tiptap/*`) without explicit user approval.
5. **Verification**: Re-run `pnpm build` and `pnpm security:check-frontend-bundle` after any dependency change.
