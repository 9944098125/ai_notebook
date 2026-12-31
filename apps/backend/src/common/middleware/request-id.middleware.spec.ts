import type { Request, Response } from 'express';

import { REQUEST_ID_HEADER } from '../constants/app.constants';
import type { RequestWithId } from '../decorators/request-id.decorator';
import { requestIdMiddleware } from './request-id.middleware';

function runMiddleware(incomingHeader?: string) {
  const req = {
    headers: incomingHeader !== undefined ? { [REQUEST_ID_HEADER]: incomingHeader } : {},
  } as unknown as RequestWithId;

  const setHeader = jest.fn();
  const res = { setHeader } as unknown as Response;
  const next = jest.fn();

  requestIdMiddleware(req as Request, res, next);
  return { req, setHeader, next };
}

describe('requestIdMiddleware', () => {
  it('generates a UUID request ID when absent and sets response header', () => {
    const { req, setHeader, next } = runMiddleware();

    expect(typeof req.requestId).toBe('string');
    expect(req.requestId?.length).toBeGreaterThan(10);
    expect(setHeader).toHaveBeenCalledWith(REQUEST_ID_HEADER, req.requestId);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('propagates a valid incoming request ID', () => {
    const incoming = 'req_abc-123.456';
    const { req, setHeader, next } = runMiddleware(incoming);

    expect(req.requestId).toBe(incoming);
    expect(setHeader).toHaveBeenCalledWith(REQUEST_ID_HEADER, incoming);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('replaces invalid or potentially unsafe incoming request IDs', () => {
    const unsafe = 'bad id\r\nInjected-Header: evil';
    const { req, setHeader, next } = runMiddleware(unsafe);

    expect(req.requestId).not.toBe(unsafe);
    expect(req.requestId).toMatch(/^[a-zA-Z0-9._-]+$/);
    expect(setHeader).toHaveBeenCalledWith(REQUEST_ID_HEADER, req.requestId);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
