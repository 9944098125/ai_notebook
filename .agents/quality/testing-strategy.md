# Testing Strategy

Use the repository's existing test runners:

- **Backend**: Jest (`pnpm --filter backend test`, `apps/backend/src/**/*.spec.ts`).
- **Frontend**: Node native test runner (`pnpm --filter @souvenir/frontend test`, `apps/frontend/src/**/*.test.mjs`).

## 1. Required Coverage Categories

Every feature or bug fix MUST include tests covering, where applicable:

- Happy-path success cases and empty states.
- Validation failures and boundary conditions (max lengths, invalid IDs).
- Authorization and cross-user / cross-notebook isolation (IDOR, scope bypass).
- Concurrency, duplicate/replay requests, HTTP `409` conflicts, and partial failures.
- Offline draft preservation, retry/backoff, and version restoration.

## 2. Honest Verification Taxonomy

Reports MUST clearly distinguish:

- **Automated tests passed**: Unit/integration tests executed after the final edit.
- **API verified**: Live HTTP checks against running NestJS endpoints.
- **Browser verified**: Live UI interaction, reload persistence, and responsive viewport checks.
- **External provider verified**: Live OpenRouter, OpenAI, Cloudinary, or SMTP calls.
- **Not verified**: Any check not executed in the current session, with reason.

Never weaken, skip, or delete tests to make a suite pass.
