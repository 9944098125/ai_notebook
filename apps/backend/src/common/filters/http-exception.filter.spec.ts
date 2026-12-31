import { ArgumentsHost, BadRequestException, HttpStatus } from '@nestjs/common';

import { ApiErrorCode, AppException } from '../exceptions/error-codes';
import { AllExceptionsFilter } from './http-exception.filter';

function createMockHost(requestId = 'req-test-1') {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const request = {
    requestId,
    method: 'GET',
    originalUrl: '/api/sample',
    url: '/api/sample',
  };

  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  it('formats standard validation HttpExceptions with requestId and code', () => {
    const { host, status, json } = createMockHost();

    filter.catch(new BadRequestException(['email must be an email']), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.BAD_REQUEST,
        code: ApiErrorCode.VALIDATION_ERROR,
        message: ['email must be an email'],
        requestId: 'req-test-1',
        path: '/api/sample',
      }),
    );
  });

  it('preserves custom AppException error codes', () => {
    const { host, status, json } = createMockHost();

    filter.catch(
      new AppException(ApiErrorCode.FORBIDDEN, 'Access denied', HttpStatus.FORBIDDEN),
      host,
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.FORBIDDEN);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.FORBIDDEN,
        code: ApiErrorCode.FORBIDDEN,
        message: 'Access denied',
      }),
    );
  });

  it('maps Mongoose duplicate key errors (11000) safely without leaking details', () => {
    const { host, status, json } = createMockHost();
    const duplicateError = {
      name: 'MongoServerError',
      code: 11000,
      message: 'E11000 duplicate key secret-value@example.com',
    };

    filter.catch(duplicateError, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    const body = json.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body.code).toBe(ApiErrorCode.DUPLICATE_RESOURCE);
    expect(JSON.stringify(body)).not.toContain('secret-value@example.com');
  });

  it('maps Mongoose network errors to 503 DATABASE_UNAVAILABLE', () => {
    const { host, status, json } = createMockHost();
    filter.catch({ name: 'MongoNetworkError', message: 'internal uri secret' }, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    const body = json.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body.code).toBe(ApiErrorCode.DATABASE_UNAVAILABLE);
    expect(JSON.stringify(body)).not.toContain('internal uri secret');
  });

  it('hides unexpected error internals and stack traces', () => {
    const { host, status, json } = createMockHost();

    filter.catch(new Error('Sensitive internal failure stack detail'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    const body = json.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body.code).toBe(ApiErrorCode.INTERNAL_ERROR);
    expect(body.message).toBe('Internal server error');
    expect(body).not.toHaveProperty('stack');
    expect(JSON.stringify(body)).not.toContain('Sensitive internal failure');
  });
});
