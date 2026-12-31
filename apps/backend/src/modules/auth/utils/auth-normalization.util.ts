import { createHash, timingSafeEqual } from 'node:crypto';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Normalizes a phone calling country code (e.g., "91", "+91", "+ 1") to `+<digits>`.
 * Returns `null` if it is not 1-4 digits.
 */
export function normalizeCountryCode(countryCode: string): string | null {
  const cleaned = countryCode.trim().replace(/[\s()-]/g, '');
  if (!cleaned) {
    return null;
  }
  const body = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  if (!/^\d{1,4}$/.test(body)) {
    return null;
  }
  return `+${body}`;
}

export interface NormalizedPhonePair {
  countryCode: string;
  phone: string;
  normalizedPhone: string;
}

/**
 * Normalizes a `{ countryCode, phone }` pair into clean calling code (`+91`),
 * national digits (`9876543210`), and full E.164 key (`+919876543210`).
 * Rejects invalid codes or combined totals outside 7-15 digits.
 */
export function normalizePhonePair(countryCode: string, phone: string): NormalizedPhonePair | null {
  const normalizedCode = normalizeCountryCode(countryCode);
  if (!normalizedCode) {
    return null;
  }

  const trimmedPhone = phone.trim();
  if (!trimmedPhone) {
    return null;
  }

  const stripped = trimmedPhone.replace(/[\s().-]/g, '');
  const digitsOnly = stripped.startsWith('+') ? stripped.slice(1) : stripped;
  if (!/^\d+$/.test(digitsOnly)) {
    return null;
  }

  const codeDigits = normalizedCode.slice(1);
  // Allow callers that already prefixed the calling code in phone, storing only the local number.
  const localDigits =
    stripped.startsWith('+') && digitsOnly.startsWith(codeDigits)
      ? digitsOnly.slice(codeDigits.length)
      : digitsOnly;

  const combinedDigits = `${codeDigits}${localDigits}`;
  if (!/^\d{4,14}$/.test(localDigits) || !/^\d{7,15}$/.test(combinedDigits)) {
    return null;
  }

  return {
    countryCode: normalizedCode,
    phone: localDigits,
    normalizedPhone: `+${combinedDigits}`,
  };
}

/**
 * Normalizes phone numbers by stripping formatting characters (spaces, dashes,
 * parentheses, dots) while preserving an optional leading `+`.
 * Returns `null` if the normalized phone is not 7-15 digits.
 */
export function normalizePhone(phone: string): string | null {
  const trimmed = phone.trim();
  if (!trimmed) {
    return null;
  }

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/[\s().-]/g, '');
  const body = hasPlus ? digits.slice(1) : digits;

  if (!/^\d{7,15}$/.test(body)) {
    return null;
  }

  return hasPlus ? `+${body}` : body;
}

export function detectLoginIdentifier(identifier: string): 'email' | 'phone' {
  return identifier.includes('@') ? 'email' : 'phone';
}

const DURATION_UNITS_MS: Record<string, number> = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

export function parseDurationToMs(value: string, fallbackMs: number): number {
  const trimmed = value.trim();
  const match = /^(\d+)([smhd])$/i.exec(trimmed);
  if (!match) {
    return fallbackMs;
  }
  const amount = Number(match[1]);
  const unitKey = (match[2] ?? '').toLowerCase();
  const multiplier = DURATION_UNITS_MS[unitKey];
  if (!Number.isFinite(amount) || amount <= 0 || !multiplier) {
    return fallbackMs;
  }
  return amount * multiplier;
}

export function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export function sanitizeUserAgent(raw: string | undefined): string | undefined {
  if (!raw) {
    return undefined;
  }
  return (
    raw
      .replace(/[\r\n]/g, ' ')
      .trim()
      .slice(0, 256) || undefined
  );
}
