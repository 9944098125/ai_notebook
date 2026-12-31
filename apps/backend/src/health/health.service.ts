import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import type { Connection } from 'mongoose';

import { SERVICE_NAME } from '../common/constants/app.constants';
import { DatabaseHealthStatus, mapReadyStateToStatus } from '../database/database.module';

export class DatabaseHealthDto {
  @ApiProperty({
    enum: ['connected', 'connecting', 'disconnecting', 'disconnected'],
    example: 'connected',
  })
  status!: DatabaseHealthStatus;
}

export class HealthChecksDto {
  @ApiProperty({ type: DatabaseHealthDto })
  database!: DatabaseHealthDto;
}

export class HealthReportDto {
  @ApiProperty({ enum: ['ok', 'degraded'], example: 'ok' })
  status!: 'ok' | 'degraded';

  @ApiProperty({ example: SERVICE_NAME })
  service!: string;

  @ApiProperty({ example: '2026-12-29T16:33:27.563Z' })
  timestamp!: string;

  @ApiProperty({ example: 42 })
  uptimeSeconds!: number;

  @ApiProperty({ type: HealthChecksDto })
  checks!: HealthChecksDto;
}

export class LivenessReportDto {
  @ApiProperty({ enum: ['ok'], example: 'ok' })
  status!: 'ok';

  @ApiProperty({ example: SERVICE_NAME })
  service!: string;

  @ApiProperty({ example: '2026-12-29T16:33:27.563Z' })
  timestamp!: string;

  @ApiProperty({ example: 42 })
  uptimeSeconds!: number;
}

export type HealthReport = HealthReportDto;
export type LivenessReport = LivenessReportDto;

@Injectable()
export class HealthService {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  getLiveness(): LivenessReport {
    return {
      status: 'ok',
      service: SERVICE_NAME,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }

  getHealth(): HealthReport {
    const databaseStatus = mapReadyStateToStatus(this.connection.readyState);
    const isHealthy = databaseStatus === 'connected';

    return {
      status: isHealthy ? 'ok' : 'degraded',
      service: SERVICE_NAME,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      checks: {
        database: {
          status: databaseStatus,
        },
      },
    };
  }
}
