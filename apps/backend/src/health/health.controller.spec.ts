import { HttpStatus } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import type { Response } from 'express';

import { HealthController } from './health.controller';
import { HealthService } from './health.service';

function createMockResponse() {
  const statusMock = jest.fn().mockReturnThis();
  return {
    status: statusMock,
  } as unknown as Response & { status: jest.Mock };
}

describe('HealthController', () => {
  const buildModule = async (readyState: number) => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        {
          provide: getConnectionToken(),
          useValue: { readyState },
        },
      ],
    }).compile();

    return moduleRef.get(HealthController);
  };

  it('returns ok status and connected database when readyState is 1', async () => {
    const controller = await buildModule(1);
    const res = createMockResponse();

    const report = controller.check(res);

    expect(report.status).toBe('ok');
    expect(report.service).toBe('souvenir-backend');
    expect(report.checks.database.status).toBe('connected');
    expect(res.status).not.toHaveBeenCalled();
  });

  it('returns degraded status and 503 when database is disconnected', async () => {
    const controller = await buildModule(0);
    const res = createMockResponse();

    const report = controller.check(res);

    expect(report.status).toBe('degraded');
    expect(report.checks.database.status).toBe('disconnected');
    expect(res.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
  });

  it('returns ok for liveness probe regardless of database state', async () => {
    const controller = await buildModule(0);

    const report = controller.live();

    expect(report.status).toBe('ok');
    expect(report.service).toBe('souvenir-backend');
    expect(typeof report.uptimeSeconds).toBe('number');
  });
});
