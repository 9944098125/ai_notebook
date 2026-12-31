# Backend Development Rules

1. **Thin controllers, rich services**: Controllers handle routing, Swagger decorators, guards, and DTO binding; services enforce ownership, business rules, and persistence.
2. **Ownership on every operation**: Every query, update, and delete MUST scope by `ownerId: new Types.ObjectId(user.id)` (from `@CurrentUser()`), never from client-supplied `ownerId` or `userId`.
3. **Strict DTO validation**: Global `ValidationPipe` runs with `whitelist: true` and `forbidNonWhitelisted: true`. Declare explicit `class-validator` decorators on all request DTOs to prevent mass assignment.
4. **Guards**:
   - Protect authenticated endpoints with `@UseGuards(AuthGuard)`.
   - Protect all state-changing (`POST`, `PUT`, `PATCH`, `DELETE`) authenticated endpoints with `@UseGuards(CsrfGuard)`.
5. **Rate limiting & body limits**: Preserve `RateLimitMiddleware`, `AuthRateLimitGuard`, and explicit payload size caps (`DEFAULT_BODY_LIMIT`, `MAX_STT_AUDIO_BYTES`, asset upload caps).
6. **Idempotency & concurrency**: Use `expectedRevision` checks (`409 CONFLICT`) for page/object edits and atomic `findOneAndUpdate` status transitions for refresh token rotation and AI action-plan claiming.
7. **Bounded queries**: Paginate list endpoints (`page`, `limit` with upper bounds) and project only required fields on list queries (e.g., omit full Tiptap `document` payloads on page-list queries).
8. **Logging**: Use NestJS `Logger` / structured JSON logger. Never log passwords, tokens, cookies, API keys, raw audio, or private user note content.
