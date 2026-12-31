import type { LogLevel } from '@nestjs/common';

const REDACTED_KEYS =
  /(secret|password|pass|token|api[-_]?key|authorization|cookie|set-cookie|uri|credential)/i;
const SENSITIVE_STRING_PATTERNS: RegExp[] = [
  /mongodb(\+srv)?:\/\/[^\s"']+/gi,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
];

function sanitizeString(value: string): string {
  let sanitized = value;
  for (const pattern of SENSITIVE_STRING_PATTERNS) {
    sanitized = sanitized.replace(pattern, '[REDACTED]');
  }
  return sanitized;
}

/**
 * Recursively redacts sensitive keys and credential-like strings from log payloads.
 * Safe against nested objects, arrays, and circular references.
 */
export function redactSensitiveFields(value: unknown, seen = new WeakSet<object>()): unknown {
  if (typeof value === 'string') {
    return sanitizeString(value);
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveFields(item, seen));
  }

  const result: Record<string, unknown> = {};
  for (const [key, entryValue] of Object.entries(value as Record<string, unknown>)) {
    result[key] = REDACTED_KEYS.test(key) ? '[REDACTED]' : redactSensitiveFields(entryValue, seen);
  }
  return result;
}

export function getLogLevels(nodeEnv: string): LogLevel[] {
  switch (nodeEnv) {
    case 'production':
      return ['log', 'warn', 'error'];
    case 'test':
      return ['error'];
    default:
      return ['log', 'warn', 'error', 'debug', 'verbose'];
  }
}

export interface StructuredLogPayload {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  requestId?: string;
  method?: string;
  path?: string;
  statusCode?: number;
  durationMs?: number;
  errorCode?: string;
  errorName?: string;
}

export function formatStructuredLog(payload: StructuredLogPayload): string {
  return JSON.stringify(redactSensitiveFields(payload));
}
