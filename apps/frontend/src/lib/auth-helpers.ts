export function readCookieValue(name: string, cookieHeader?: string): string | null {
  const source = cookieHeader ?? (typeof document !== 'undefined' ? document.cookie : '');
  if (!source) {
    return null;
  }
  const parts = source.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(trimmed.slice(eqIndex + 1));
    }
  }
  return null;
}

/**
 * Prevents open redirects by allowing only same-origin single-slash relative paths.
 */
export function sanitizeRedirectPath(
  candidate: string | null | undefined,
  fallback = '/account',
): string {
  if (!candidate) {
    return fallback;
  }
  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  return trimmed;
}
