# NestJS 12 Rules

- **Module encapsulation**: Export only intended services from feature modules; import `AppConfigModule` globally via `AppModule`.
- **Dependency injection**: Prefer constructor injection; use `@Optional()` and `@Inject(forwardRef(...))` only where circular references are unavoidable.
- **Guards & decorators**: Use `AuthGuard`, `CsrfGuard`, `AuthRateLimitGuard`, and `@CurrentUser()` consistently across modules.
- **DTOs & Swagger**: Use `class-validator` + `class-transformer` + `@nestjs/swagger` decorators so runtime validation and `/api/docs` stay synchronized.
- **Graceful shutdown**: Call `app.enableShutdownHooks()` and close Mongoose connections cleanly on `SIGTERM`.
