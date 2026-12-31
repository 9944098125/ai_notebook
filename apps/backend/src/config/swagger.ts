import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { ApiErrorResponseDto } from '../common/types/api.types';
import { ACCESS_TOKEN_COOKIE } from '../modules/auth/auth.constants';

export function buildSwaggerDocument(app: INestApplication) {
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Souvenir API')
    .setDescription(
      'REST API foundation and cookie-based authentication system for the Souvenir digital notebook application.',
    )
    .setVersion('0.2.0')
    .addCookieAuth(ACCESS_TOKEN_COOKIE)
    .addTag('Health', 'Service liveness and dependency readiness probes')
    .addTag('Auth', 'Registration, login, session refresh, logout, and password recovery')
    .addTag('Users', 'Profile management, contact details, password, avatar, and preferences')
    .addTag(
      'Topics',
      'Topic creation, organization, filtering, archiving, reordering, and deletion',
    )
    .addTag('Notebooks', 'Notebook management, covers, organization, and favorites')
    .addTag('Pages', 'Notebook pages, templates, dimensions, backgrounds, and ordering')
    .addTag('Sessions', 'Authenticated user session management')
    .build();

  return SwaggerModule.createDocument(app, swaggerConfig, {
    extraModels: [ApiErrorResponseDto],
  });
}

export function setupSwagger(app: INestApplication, apiPrefix: string): void {
  const document = buildSwaggerDocument(app);
  SwaggerModule.setup(`${apiPrefix}/docs`, app, document, {
    swaggerOptions: {
      persistAuthorization: false,
    },
  });
}
