# Bug Fixing Workflow

1. **Reproduce first**: Confirm the defect via failing test, API call, server log, or browser reproduction before editing.
2. **Find the root cause**: Trace the full request/state lifecycle (e.g., frontend form → `api-client` → NestJS guard/DTO → service → Mongoose schema) instead of patching symptoms.
3. **Fix cleanly**: Apply the smallest targeted fix preserving existing architecture and backward compatibility.
4. **Add regression tests**: Write a test that fails without the fix and passes with it.
5. **Verify**: Re-run the full verification suite and re-check the reproduced workflow end-to-end.
