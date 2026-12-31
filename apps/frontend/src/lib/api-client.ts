import { env } from '@/config/env';
import { readCookieValue, sanitizeRedirectPath } from '@/lib/auth-helpers';

export { readCookieValue, sanitizeRedirectPath };

export const CSRF_COOKIE_NAME = 'souvenir_csrf_token';
export const CSRF_HEADER_NAME = 'X-CSRF-Token';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const REFRESH_EXCLUDED_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
]);

export interface ApiErrorPayload {
  statusCode: number;
  code?: string;
  message?: string | string[];
  error?: string;
  details?: Record<string, unknown>;
  requestId?: string;
}

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details: string[];
  readonly metadata?: Record<string, unknown>;
  readonly requestId?: string;

  constructor(payload: ApiErrorPayload) {
    const details = Array.isArray(payload.message)
      ? payload.message
      : payload.message
        ? [payload.message]
        : ['An unexpected error occurred.'];
    super(details[0] ?? 'An unexpected error occurred.');
    this.name = 'ApiClientError';
    this.statusCode = payload.statusCode;
    this.code = payload.code ?? 'INTERNAL_ERROR';
    this.details = details;
    this.metadata = payload.details;
    this.requestId = payload.requestId;
  }
}

let inFlightRefresh: Promise<boolean> | null = null;
let inFlightCsrf: Promise<string | null> | null = null;
let inMemoryCsrfToken: string | null = null;

export function getActiveCsrfToken(): string | null {
  return readCookieValue(CSRF_COOKIE_NAME) || inMemoryCsrfToken;
}

function captureCsrfFromResponse(response: Response): void {
  const headerToken = response.headers.get(CSRF_HEADER_NAME);
  if (headerToken && headerToken.trim()) {
    inMemoryCsrfToken = headerToken.trim();
  }
}

/**
 * Hydrates the active session's CSRF token for cross-origin deployments (e.g. Vercel -> Railway)
 * where `document.cookie` cannot read the API origin's CSRF cookie after a page reload.
 */
export async function ensureCsrfToken(force = false): Promise<string | null> {
  if (!force) {
    const existing = getActiveCsrfToken();
    if (existing) return existing;
  }

  if (inFlightCsrf) {
    return inFlightCsrf;
  }

  inFlightCsrf = (async () => {
    try {
      const response = await fetch(`${env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '')}/auth/csrf`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });
      captureCsrfFromResponse(response);
      if (response.ok) {
        const body = (await response.json().catch(() => null)) as {
          csrfToken?: string | null;
        } | null;
        if (body?.csrfToken && body.csrfToken.trim()) {
          inMemoryCsrfToken = body.csrfToken.trim();
        }
      }
      return getActiveCsrfToken();
    } catch {
      return null;
    } finally {
      inFlightCsrf = null;
    }
  })();

  return inFlightCsrf;
}

async function performTokenRefresh(): Promise<boolean> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    try {
      const headers = new Headers();
      const csrfToken = getActiveCsrfToken();
      if (csrfToken) {
        headers.set(CSRF_HEADER_NAME, csrfToken);
      }

      const response = await fetch(`${env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '')}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers,
      });
      captureCsrfFromResponse(response);
      return response.ok;
    } catch {
      return false;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipRefresh?: boolean;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const method = (options.method ?? 'GET').toUpperCase();
  const url = `${env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '')}${normalizedPath}`;

  if (
    STATE_CHANGING_METHODS.has(method) &&
    !REFRESH_EXCLUDED_PATHS.has(normalizedPath) &&
    !getActiveCsrfToken() &&
    !options.skipRefresh
  ) {
    await ensureCsrfToken();
  }

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = new Headers(options.headers);
  if (options.body !== undefined && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (STATE_CHANGING_METHODS.has(method)) {
    const csrfToken = getActiveCsrfToken();
    if (csrfToken) {
      headers.set(CSRF_HEADER_NAME, csrfToken);
    }
  }

  const response = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: 'include',
    body:
      options.body === undefined
        ? undefined
        : isFormData
          ? (options.body as FormData)
          : JSON.stringify(options.body),
  });

  captureCsrfFromResponse(response);

  if (normalizedPath === '/auth/logout' && response.ok) {
    inMemoryCsrfToken = null;
  }

  if (
    response.status === 401 &&
    !options.skipRefresh &&
    !REFRESH_EXCLUDED_PATHS.has(normalizedPath)
  ) {
    const refreshed = await performTokenRefresh();
    if (refreshed) {
      return apiRequest<T>(normalizedPath, { ...options, skipRefresh: true });
    }
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errorPayload =
      typeof parsed === 'object' && parsed !== null
        ? (parsed as ApiErrorPayload)
        : { statusCode: response.status, message: response.statusText || 'Request failed.' };
    throw new ApiClientError({ ...errorPayload, statusCode: response.status });
  }

  return parsed as T;
}
