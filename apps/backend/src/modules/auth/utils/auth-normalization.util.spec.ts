import {
  detectLoginIdentifier,
  hashToken,
  isValidEmailFormat,
  normalizeCountryCode,
  normalizeEmail,
  normalizePhone,
  normalizePhonePair,
  parseDurationToMs,
  safeEqualString,
} from './auth-normalization.util';

describe('auth-normalization.util', () => {
  it('normalizes and validates email addresses', () => {
    expect(normalizeEmail('  Aarav.Sharma@Example.COM ')).toBe('aarav.sharma@example.com');
    expect(isValidEmailFormat('aarav@example.com')).toBe(true);
    expect(isValidEmailFormat('not-an-email')).toBe(false);
  });

  it('normalizes countryCode and phone pairs cleanly and rejects invalid inputs', () => {
    expect(normalizeCountryCode('91')).toBe('+91');
    expect(normalizeCountryCode(' +1 ')).toBe('+1');
    expect(normalizeCountryCode('abc')).toBeNull();
    expect(normalizeCountryCode('+12345')).toBeNull();

    expect(normalizePhonePair('+91', '98765 43210')).toEqual({
      countryCode: '+91',
      phone: '9876543210',
      normalizedPhone: '+919876543210',
    });
    expect(normalizePhonePair('1', '(555) 123-4567')).toEqual({
      countryCode: '+1',
      phone: '5551234567',
      normalizedPhone: '+15551234567',
    });
    expect(normalizePhonePair('+91', '+919876543210')).toEqual({
      countryCode: '+91',
      phone: '9876543210',
      normalizedPhone: '+919876543210',
    });
    expect(normalizePhonePair('+91', '12')).toBeNull();
    expect(normalizePhonePair('', '9876543210')).toBeNull();
  });

  it('normalizes legacy phone strings and rejects invalid lengths', () => {
    expect(normalizePhone('+91 (98765) 432-10')).toBe('+919876543210');
    expect(normalizePhone('98765 43210')).toBe('9876543210');
    expect(normalizePhone('123')).toBeNull();
    expect(normalizePhone('abc-def')).toBeNull();
  });

  it('detects login identifier type accurately', () => {
    expect(detectLoginIdentifier('user@example.com')).toBe('email');
    expect(detectLoginIdentifier('+919876543210')).toBe('phone');
  });

  it('parses duration strings and falls back safely', () => {
    expect(parseDurationToMs('30m', 1000)).toBe(30 * 60 * 1000);
    expect(parseDurationToMs('7d', 1000)).toBe(7 * 24 * 60 * 60 * 1000);
    expect(parseDurationToMs('bad', 5000)).toBe(5000);
  });

  it('hashes tokens deterministically and compares strings in constant time', () => {
    const hashA = hashToken('token-value');
    const hashB = hashToken('token-value');
    expect(hashA).toHaveLength(64);
    expect(hashA).toBe(hashB);
    expect(safeEqualString(hashA, hashB)).toBe(true);
    expect(safeEqualString(hashA, hashToken('other'))).toBe(false);
  });
});
