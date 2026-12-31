import { formatStructuredLog, getLogLevels, redactSensitiveFields } from './logger.util';

describe('logger.util', () => {
  it('redacts sensitive fields recursively in nested objects and arrays', () => {
    const input = {
      method: 'POST',
      headers: {
        authorization: 'Bearer secret-token-value',
        cookie: 'sid=abc',
        'x-request-id': 'req-123',
      },
      nested: [
        {
          password: 'my-password',
          apiKey: 'sk-12345',
          safeField: 'hello',
        },
      ],
    };

    const output = redactSensitiveFields(input) as Record<string, unknown>;
    const headers = output.headers as Record<string, unknown>;
    const nested = output.nested as Array<Record<string, unknown>>;

    expect(headers.authorization).toBe('[REDACTED]');
    expect(headers.cookie).toBe('[REDACTED]');
    expect(headers['x-request-id']).toBe('req-123');
    expect(nested[0]?.password).toBe('[REDACTED]');
    expect(nested[0]?.apiKey).toBe('[REDACTED]');
    expect(nested[0]?.safeField).toBe('hello');
  });

  it('sanitizes MongoDB URIs and Bearer tokens inside string values', () => {
    const log = formatStructuredLog({
      timestamp: '2026-12-29T00:00:00.000Z',
      level: 'error',
      path: '/api/health',
      errorName: 'Failed to connect mongodb+srv://admin:secret@cluster.mongodb.net/db',
    });

    expect(log).not.toContain('admin:secret');
    expect(log).toContain('[REDACTED]');
  });

  it('handles circular references safely', () => {
    const obj: Record<string, unknown> = { ok: true };
    obj.self = obj;

    const redacted = redactSensitiveFields(obj) as Record<string, unknown>;
    expect(redacted.self).toBe('[Circular]');
  });

  it('returns environment-appropriate log levels', () => {
    expect(getLogLevels('production')).toEqual(['log', 'warn', 'error']);
    expect(getLogLevels('test')).toEqual(['error']);
    expect(getLogLevels('development')).toContain('debug');
  });
});
