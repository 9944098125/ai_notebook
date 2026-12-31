import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

import type { RequestWithId } from '../decorators/request-id.decorator';
import { ApiErrorCode, errorCodeFromStatus } from '../exceptions/error-codes';
import { mapMongooseError } from '../exceptions/mongoose-error.mapper';
import type { ApiErrorResponse } from '../types/api.types';
import { formatStructuredLog } from '../utils/logger.util';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithId>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ApiErrorCode = ApiErrorCode.INTERNAL_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';
    let details: Record<string, unknown> | undefined;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      code = errorCodeFromStatus(statusCode);
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        error = exception.name;
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const body = exceptionResponse as Record<string, unknown>;
        if (typeof body.message === 'string' || Array.isArray(body.message)) {
          message = body.message as string | string[];
        }
        if (typeof body.error === 'string') {
          error = body.error;
        } else {
          error = exception.name;
        }
        if (
          typeof body.code === 'string' &&
          Object.values(ApiErrorCode).includes(body.code as ApiErrorCode)
        ) {
          code = body.code as ApiErrorCode;
        }
        if (
          typeof body.details === 'object' &&
          body.details !== null &&
          !Array.isArray(body.details)
        ) {
          details = body.details as Record<string, unknown>;
        }
      }
    } else {
      const mappedDbError = mapMongooseError(exception);
      if (mappedDbError) {
        statusCode = mappedDbError.statusCode;
        code = mappedDbError.code;
        message = mappedDbError.message;
        error = mappedDbError.error;
      }
    }

    const requestPath = request.originalUrl ?? request.url;
    const timestamp = new Date().toISOString();

    const payload: ApiErrorResponse = {
      statusCode,
      code,
      message,
      error,
      ...(details ? { details } : {}),
      requestId: request.requestId,
      timestamp,
      path: requestPath,
    };

    const logEntry = formatStructuredLog({
      timestamp,
      level: statusCode >= 500 ? 'error' : 'warn',
      requestId: request.requestId,
      method: request.method,
      path: requestPath,
      statusCode,
      errorCode: code,
      errorName: exception instanceof Error ? exception.name : 'UnknownException',
    });

    if (statusCode >= 500) {
      this.logger.error(logEntry);
    } else {
      this.logger.warn(logEntry);
    }

    response.status(statusCode).json(payload);
  }
}
