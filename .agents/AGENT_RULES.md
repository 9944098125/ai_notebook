# AGENT_RULES.md — Mandatory Global Instructions

These rules govern all AI coding agents working in **Souvenir**. Requirement strength uses RFC-style keywords: **MUST**, **MUST NOT**, **SHOULD**, and **MAY**.

## 1. Core Engineering Principles

1. **Inspect before editing**: Agents MUST read the relevant implementation, tests, and documentation before proposing or writing code.
2. **Never invent**: Agents MUST NOT fabricate file paths, APIs, schemas, environment variables, or dependencies.
3. **Preserve working architecture**: Agents MUST NOT rebuild working functionality (such as Tiptap v3, `PageSaveCoordinator`, `CanvasSaveCoordinator`, `AuthGuard`, `CsrfGuard`, or `AssetsService`) unnecessarily.
4. **Minimal, focused diffs**: Agents MUST make the smallest correct change, avoid unrelated edits, and eliminate duplicated logic.
5. **Backward compatibility**: Agents MUST preserve existing API contracts, stored documents, and user data unless a breaking change is explicitly approved.
6. **Strict TypeScript**: Agents MUST adhere to `strict: true`, `noUncheckedIndexedAccess: true`, and `noImplicitOverride: true`. Agents MUST NOT use `any`, unsafe type assertions, or `@ts-ignore`/`@ts-expect-error` to silence compiler errors.
7. **Honest verification**: Agents MUST NOT weaken tests, skip failing checks, or claim a feature, browser flow, database operation, provider call, or deployment works without directly observing verification evidence.
8. **Secrets & environment safety**: Agents MUST NOT read-expose, log, or commit secrets, tokens, or credentials, and MUST NOT modify `.env` files or root `inputs.txt` unless explicitly authorized.
9. **Dependencies & cleanliness**: Agents MUST NOT install unnecessary dependencies or leave debugging code, temporary credentials, or test artifacts in production code.

## 2. Standard Task Workflow

Every non-trivial task MUST follow this sequence:

1. **Understand the request**: Identify explicit requirements, constraints, and acceptance criteria.
2. **Inspect the codebase**: Locate and read relevant backend modules, frontend features, schemas, and tests.
3. **Map dependencies**: Identify affected modules, shared contracts, and potential regressions.
4. **Plan**: Present or outline a concise implementation plan for complex or multi-file changes.
5. **Implement**: Write the smallest cohesive, well-typed solution following existing conventions.
6. **Test**: Add or update unit, integration, or regression tests covering success, failure, and boundary/security cases.
7. **Verify**: Run `pnpm format:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `pnpm security:check-frontend-bundle` (plus browser/API checks where applicable).
8. **Review**: Inspect the final diff for unused code, duplication, missing error handling, or boundary violations.
9. **Report**: Summarize exact files changed, verification command results, and any remaining risks or `NOT VERIFIED` items.

## 3. Related Rule Domains

- Architecture & module boundaries: [`architecture/system-architecture.md`](./architecture/system-architecture.md)
- Frontend & Backend coding rules: [`development/coding-standards.md`](./development/coding-standards.md)
- Security & AI guardrails: [`security/security-baseline.md`](./security/security-baseline.md), [`security/ai-security.md`](./security/ai-security.md)
- Editor & persistence preservation: [`technology/tiptap-editor.md`](./technology/tiptap-editor.md)
- Testing & release readiness: [`quality/testing-strategy.md`](./quality/testing-strategy.md), [`quality/production-readiness.md`](./quality/production-readiness.md)
