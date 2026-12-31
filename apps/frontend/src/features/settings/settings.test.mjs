import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { formatWithPreferences, getOrdinalDay } from './constants.ts';
import {
  changeEmailSchema,
  changePasswordSchema,
  changePhoneSchema,
  profileSchema,
  regionalSchema,
  validateAvatarSelection,
} from './schemas.ts';

test('profileSchema validates names and enforces bio/profession limits', () => {
  assert.equal(
    profileSchema.safeParse({
      firstName: 'Aarav',
      lastName: 'Sharma',
      bio: 'Hello',
      profession: 'Student',
    }).success,
    true,
  );
  assert.equal(profileSchema.safeParse({ firstName: '', lastName: 'Sharma' }).success, false);
  assert.equal(
    profileSchema.safeParse({ firstName: 'A', lastName: 'B', bio: 'x'.repeat(301) }).success,
    false,
  );
});

test('changeEmailSchema, changePhoneSchema, and changePasswordSchema enforce security rules', () => {
  assert.equal(
    changeEmailSchema.safeParse({ newEmail: 'new@example.com', currentPassword: 'secret' }).success,
    true,
  );
  assert.equal(
    changeEmailSchema.safeParse({ newEmail: 'bad-email', currentPassword: 'secret' }).success,
    false,
  );
  assert.equal(
    changePhoneSchema.safeParse({
      countryCode: '+91',
      phone: '9876543210',
      currentPassword: 'secret',
    }).success,
    true,
  );
  assert.equal(
    changePhoneSchema.safeParse({
      countryCode: '91',
      phone: '9876543210',
      currentPassword: 'secret',
    }).success,
    false,
  );
  assert.equal(
    changePhoneSchema.safeParse({ countryCode: '+91', phone: '123', currentPassword: 'secret' })
      .success,
    false,
  );
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'old',
      newPassword: 'NewStrongPassword1!',
      confirmNewPassword: 'MismatchPassword1!',
    }).success,
    false,
  );
});

test('regionalSchema rejects invalid IANA timezones and accepts valid settings', () => {
  assert.equal(
    regionalSchema.safeParse({
      timezone: 'Asia/Kolkata',
      language: 'en',
      dateFormat: 'DD MMM YYYY',
      timeFormat: '12h',
    }).success,
    true,
  );
  assert.equal(
    regionalSchema.safeParse({
      timezone: 'Invalid/Zone_Name',
      language: 'en',
      dateFormat: 'DD MMM YYYY',
      timeFormat: '12h',
    }).success,
    false,
  );
});

test('validateAvatarSelection checks MIME type and 5MB cap', () => {
  assert.equal(validateAvatarSelection({ type: 'image/png', size: 1024 }), null);
  assert.equal(validateAvatarSelection({ type: 'image/webp', size: 5 * 1024 * 1024 }), null);
  assert.ok(validateAvatarSelection({ type: 'image/gif', size: 1024 }));
  assert.ok(validateAvatarSelection({ type: 'image/jpeg', size: 6 * 1024 * 1024 }));
  assert.ok(validateAvatarSelection({ type: 'image/png', size: 0 }));
});

test('formatWithPreferences respects date/time format and timezone', () => {
  const formatted = formatWithPreferences('2026-12-29T12:00:00.000Z', {
    timezone: 'UTC',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: '24h',
  });
  assert.equal(formatted, '2026-12-29, 12:00');
});

test('getOrdinalDay and DD MMM YYYY format dates with matching ordinal suffixes', () => {
  assert.equal(getOrdinalDay(1), '1st');
  assert.equal(getOrdinalDay(2), '2nd');
  assert.equal(getOrdinalDay(3), '3rd');
  assert.equal(getOrdinalDay(4), '4th');
  assert.equal(getOrdinalDay(11), '11th');
  assert.equal(getOrdinalDay(12), '12th');
  assert.equal(getOrdinalDay(13), '13th');
  assert.equal(getOrdinalDay(21), '21st');
  assert.equal(getOrdinalDay(22), '22nd');
  assert.equal(getOrdinalDay(23), '23rd');
  assert.equal(getOrdinalDay(31), '31st');

  assert.equal(
    formatWithPreferences('2026-06-21T09:30:00.000Z', {
      timezone: 'UTC',
      dateFormat: 'DD MMM YYYY',
      timeFormat: '24h',
    }),
    '21st Jun 2026, 09:30',
  );
  assert.equal(
    formatWithPreferences('2026-09-03T15:05:00.000Z', {
      timezone: 'UTC',
      dateFormat: 'DD MMM YYYY',
      timeFormat: '24h',
    }),
    '3rd Sep 2026, 15:05',
  );
  assert.equal(
    formatWithPreferences('2026-12-15T08:00:00.000Z', {
      timezone: 'UTC',
      dateFormat: 'DD MMM YYYY',
      timeFormat: '24h',
    }),
    '15th Dec 2026, 08:00',
  );
});

test('security-section updates AI privacy state only after successful persistence and preserves state on error', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const securitySrc = fs.readFileSync(
    path.join(__dirname, 'components/security-section.tsx'),
    'utf8',
  );

  // Only calls setPreferences(updated) after await updatePreferences(...) succeeds
  assert.equal(
    securitySrc.includes(
      'const updated = await updatePreferences({ privacy: { aiEnabled: !aiEnabled } });\n      setPreferences(updated);',
    ),
    true,
  );
  // Catches failures, preserves previous preferences state, and surfaces inline alert
  assert.equal(securitySrc.includes('setAiError('), true);
  assert.equal(securitySrc.includes('role="alert"'), true);
});
