import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';

import { HealthReportDto, HealthService, LivenessReportDto } from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Report application availability and database connectivity' })
  @ApiOkResponse({ description: 'Application and database are healthy', type: HealthReportDto })
  @ApiServiceUnavailableResponse({
    description: 'Application is running, database is unavailable',
    type: HealthReportDto,
  })
  check(@Res({ passthrough: true }) res: Response): HealthReportDto {
    const report = this.healthService.getHealth();
    if (report.status !== 'ok') {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return report;
  }

  @Get('live')
  @ApiOperation({ summary: 'Lightweight process liveness probe' })
  @ApiOkResponse({ description: 'Process is running', type: LivenessReportDto })
  live(): LivenessReportDto {
    return this.healthService.getLiveness();
  }
}
