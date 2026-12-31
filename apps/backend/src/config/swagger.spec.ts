import { Test } from '@nestjs/testing';

import { HealthController } from '../health/health.controller';
import { HealthService } from '../health/health.service';
import { buildSwaggerDocument } from './swagger';

describe('buildSwaggerDocument', () => {
  it('generates valid OpenAPI documentation with health endpoints and no secrets', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: {
            getHealth: jest.fn(),
            getLiveness: jest.fn(),
          },
        },
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');

    const document = buildSwaggerDocument(app);
    const serialized = JSON.stringify(document);

    expect(document.openapi).toMatch(/^3\./);
    expect(document.info.title).toBe('Souvenir API');
    expect(document.paths).toHaveProperty('/api/health');
    expect(document.paths).toHaveProperty('/api/health/live');
    expect(document.components?.schemas).toHaveProperty('ApiErrorResponseDto');
    expect(document.components?.schemas).toHaveProperty('HealthReportDto');
    expect(serialized).not.toContain('mongodb+srv://');
    expect(serialized).not.toContain('JWT_ACCESS_SECRET');

    await app.close();
  });
});
