# Security Baseline

Souvenir applies defense-in-depth across OWASP Top 10 risks.

1. **Least privilege**: Enforce authentication, CSRF, and `ownerId` authorization on every protected backend route and database query.
2. **Server-side trust boundary**: Never trust frontend-supplied user IDs, roles, authorization flags, filenames, or MIME headers.
3. **Security headers & CORS**: Keep `helmet` enabled (`src/main.ts`), `CORS_ORIGINS`/`CORS_ORIGIN` explicit (wildcard `*` forbidden in `NODE_ENV=production`), and body size limits enforced.
4. **XSS & injection prevention**: Use parameterized Mongoose queries, strict `ValidationPipe`, Tiptap structured JSON nodes (no unsafe raw HTML), and zero `dangerouslySetInnerHTML` in React components.
5. **File uploads**: Validate MIME type, file size, and magic-byte signatures in `AssetsService` before uploading to Cloudinary.
6. **Rate limiting**: Enforce `RateLimitMiddleware` globally and `AuthRateLimitGuard` / per-user limiters on auth, AI, and audio routes.
7. **No disabled controls**: Agents MUST NOT disable guards, validation pipes, CSRF checks, or security tests to make builds or tests pass.
8. **Bundle secret scan**: Always run `pnpm security:check-frontend-bundle` after frontend builds.
