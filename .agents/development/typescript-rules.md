# TypeScript Rules

Both `apps/frontend/tsconfig.json` and `apps/backend/tsconfig.json` enforce strict compilation.

1. **Compiler flags**: `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, and `noFallthroughCasesInSwitch: true` MUST remain enabled.
2. **No `any`**: `@typescript-eslint/no-explicit-any` is an error. Use `unknown` + runtime narrowing/Zod parsing or explicit generics instead.
3. **Safe indexing**: Because `noUncheckedIndexedAccess` is enabled, always check array/record lookups (`arr[0]`, `map[key]`) before dereferencing.
4. **Explicit overrides**: Subclass methods overriding base methods MUST use `override`.
5. **No suppression**: Agents MUST NOT use `@ts-ignore`, `@ts-expect-error`, or `eslint-disable` to hide type errors; fix the underlying types.
6. **No `moduleResolution: "node"` or `baseUrl` regressions**: `apps/backend/tsconfig.json` uses `"moduleResolution": "node10"` with relative imports.
