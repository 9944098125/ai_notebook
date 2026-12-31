import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { ApiErrorCode } from '../exceptions/error-codes';

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface ApiErrorResponse {
  statusCode: number;
  code: ApiErrorCode;
  message: string | string[];
  error: string;
  details?: Record<string, unknown>;
  requestId?: string;
  timestamp: string;
  path: string;
}

export class ApiErrorResponseDto implements ApiErrorResponse {
  @ApiProperty({ example: 400 })
  statusCode!: number;

  @ApiProperty({ enum: ApiErrorCode, example: ApiErrorCode.VALIDATION_ERROR })
  code!: ApiErrorCode;

  @ApiProperty({
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: 'Validation failed',
  })
  message!: string | string[];

  @ApiProperty({ example: 'Bad Request' })
  error!: string;

  @ApiPropertyOptional({
    description: 'Safe structured error metadata (e.g., revision conflict details)',
    type: 'object',
    additionalProperties: true,
  })
  details?: Record<string, unknown>;

  @ApiPropertyOptional({ example: 'd9b90a44-d219-4a44-ab44-62fb0b245900' })
  requestId?: string;

  @ApiProperty({ example: '2026-12-29T16:33:27.563Z' })
  timestamp!: string;

  @ApiProperty({ example: '/api/example' })
  path!: string;
}
