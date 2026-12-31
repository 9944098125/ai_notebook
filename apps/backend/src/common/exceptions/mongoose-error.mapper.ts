import { HttpStatus } from '@nestjs/common';

import { ApiErrorCode } from './error-codes';

export interface MappedDatabaseError {
  statusCode: HttpStatus;
  code: ApiErrorCode;
  message: string;
  error: string;
}

const NETWORK_ERROR_NAMES = new Set([
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoServerSelectionError',
  'MongoNotConnectedError',
  'MongooseServerSelectionError',
]);

/**
 * Safely translates known Mongoose / MongoDB driver errors into client-safe
 * HTTP responses without exposing raw database messages, keys, or URIs.
 */
export function mapMongooseError(exception: unknown): MappedDatabaseError | null {
  if (typeof exception !== 'object' || exception === null) {
    return null;
  }

  const record = exception as { name?: unknown; code?: unknown };
  const name = typeof record.name === 'string' ? record.name : '';
  const code = typeof record.code === 'number' ? record.code : undefined;

  if (code === 11000) {
    return {
      statusCode: HttpStatus.CONFLICT,
      code: ApiErrorCode.DUPLICATE_RESOURCE,
      message: 'A resource with the provided unique value already exists.',
      error: 'Conflict',
    };
  }

  if (name === 'ValidationError') {
    return {
      statusCode: HttpStatus.BAD_REQUEST,
      code: ApiErrorCode.VALIDATION_ERROR,
      message: 'Database validation failed for the submitted data.',
      error: 'Bad Request',
    };
  }

  if (name === 'CastError') {
    return {
      statusCode: HttpStatus.BAD_REQUEST,
      code: ApiErrorCode.VALIDATION_ERROR,
      message: 'Invalid identifier or field format.',
      error: 'Bad Request',
    };
  }

  if (NETWORK_ERROR_NAMES.has(name)) {
    return {
      statusCode: HttpStatus.SERVICE_UNAVAILABLE,
      code: ApiErrorCode.DATABASE_UNAVAILABLE,
      message: 'Database service is temporarily unavailable.',
      error: 'Service Unavailable',
    };
  }

  return null;
}
