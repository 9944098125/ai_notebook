# Coding Standards

1. **Small, cohesive units**: Keep functions and components focused on a single responsibility with shallow nesting and early returns.
2. **No duplicated logic**: Extract shared helpers or parameterize variants instead of duplicating blocks across files or within a module.
3. **Preserve existing patterns**: Reuse `AppException`, `ApiClientError`, `ConfirmDialog`, `Select`, `Button`, `Tooltip`, and existing feature hooks/utils instead of reinventing primitives.
4. **Documentation integrity**: Preserve existing comments and docstrings unrelated to your change; add concise docstrings to new public functions/classes and comment the non-obvious _why_, not the _what_.
5. **Formatting & linting**: Conform to `.prettierrc` and `.editorconfig`. Run `pnpm format:check` and `pnpm lint` before finishing.
6. **Zero dead code**: Remove unused imports, variables, and obsolete helpers introduced or orphaned by your change.
