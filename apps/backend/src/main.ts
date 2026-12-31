import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import helmet from 'helmet';

import { AppModule } from './app.module';
import { DEFAULT_BODY_LIMIT, SERVICE_NAME } from './common/constants/app.constants';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { requestIdMiddleware } from './common/middleware/request-id.middleware';
import { createGlobalValidationPipe } from './common/pipes/validation.pipe';
import { createRateLimitMiddleware } from './common/rate-limit/rate-limit.middleware';
import { InMemoryRateLimiter } from './common/rate-limit/rate-limit.service';
import { getLogLevels } from './common/utils/logger.util';
import { isCookieSecretPlaceholder } from './config/env.schema';
import { setupSwagger } from './config/swagger';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const initialEnv = process.env.NODE_ENV ?? 'development';

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: getLogLevels(initialEnv),
  });

  const configService = app.get(ConfigService);
  const nodeEnv = configService.getOrThrow<string>('app.nodeEnv');
  const port = configService.getOrThrow<number>('app.port');
  const apiPrefix = configService.getOrThrow<string>('app.apiPrefix');
  const corsOrigins = configService.getOrThrow<string[]>('security.corsOrigins');
  const rateLimitTtl = configService.getOrThrow<number>('security.rateLimitTtl');
  const rateLimitMax = configService.getOrThrow<number>('security.rateLimitMax');
  const trustProxy = configService.getOrThrow<boolean>('security.trustProxy');
  const cookieSecret = configService.getOrThrow<string>('auth.cookieSecret');

  if (trustProxy) {
    app.set('trust proxy', 1);
  }

  if (isCookieSecretPlaceholder(cookieSecret)) {
    logger.warn(
      'COOKIE_SECRET is currently using a placeholder value. Replace it with a strong random secret before enabling authentication.',
    );
  }

  // Request correlation IDs must run before logging, rate limiting, and exception handling.
  app.use(requestIdMiddleware);

  // Security headers and explicit request payload limits.
  app.use(
    helmet({
      contentSecurityPolicy: nodeEnv === 'production' ? undefined : false,
    }),
  );
  app.use(json({ limit: DEFAULT_BODY_LIMIT }));
  app.use(urlencoded({ extended: true, limit: DEFAULT_BODY_LIMIT }));
  app.use(cookieParser());

  app.setGlobalPrefix(apiPrefix);

  const allowedOrigins = new Set(corsOrigins);
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Allow non-browser requests with no Origin header (e.g., curl, health checks).
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedOrigins.has(origin) || (nodeEnv !== 'production' && allowedOrigins.has('*'))) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-CSRF-Token'],
    exposedHeaders: [
      'X-Request-Id',
      'X-CSRF-Token',
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
      'Retry-After',
    ],
  });

  // Bounded in-memory rate-limiting foundation (excludes health probes & Swagger docs).
  const rateLimiter = new InMemoryRateLimiter({
    ttlMs: rateLimitTtl,
    maxRequests: rateLimitMax,
  });
  const cleanupTimer = setInterval(
    () => {
      rateLimiter.cleanupExpired();
    },
    Math.max(rateLimitTtl, 60_000),
  );
  cleanupTimer.unref();

  app.use(
    createRateLimitMiddleware({
      limiter: rateLimiter,
      trustProxy,
      excludePaths: [`/${apiPrefix}/health`, `/${apiPrefix}/docs`, `/${apiPrefix}/docs-json`],
    }),
  );

  app.useGlobalPipes(createGlobalValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new LoggingInterceptor());

  setupSwagger(app, apiPrefix);

  // Ensure SIGINT / SIGTERM trigger NestJS & Mongoose cleanup hooks.
  app.enableShutdownHooks();

  await app.listen(port);
  logger.log(
    `${SERVICE_NAME} listening on http://localhost:${port}/${apiPrefix} (env: ${nodeEnv}, docs: /${apiPrefix}/docs)`,
  );
}

void bootstrap();
