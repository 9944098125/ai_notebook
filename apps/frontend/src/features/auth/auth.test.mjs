import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from './schemas.ts';
import { readCookieValue, sanitizeRedirectPath } from '../../lib/auth-helpers.ts';

const authDir = path.resolve(import.meta.dirname);

test('loginSchema validates email mode and countryCode+phone mode', () => {
  assert.equal(
    loginSchema.safeParse({ loginMode: 'email', identifier: 'user@example.com', password: 'pw' })
      .success,
    true,
  );
  assert.equal(
    loginSchema.safeParse({
      loginMode: 'phone',
      countryCode: '+91',
      phone: '9876543210',
      password: 'pw',
    }).success,
    true,
  );
  assert.equal(
    loginSchema.safeParse({ loginMode: 'email', identifier: '', password: 'pw' }).success,
    false,
  );
  assert.equal(
    loginSchema.safeParse({
      loginMode: 'phone',
      countryCode: '',
      phone: '9876543210',
      password: 'pw',
    }).success,
    false,
  );
  assert.equal(
    loginSchema.safeParse({ loginMode: 'phone', countryCode: '+91', phone: '12', password: 'pw' })
      .success,
    false,
  );
  assert.equal(
    loginSchema.safeParse({ loginMode: 'email', identifier: 'user@example.com', password: '' })
      .success,
    false,
  );
});

test('registerSchema enforces password policy, countryCode+phone validity, and confirmation match', () => {
  const valid = {
    firstName: 'Aarav',
    lastName: 'Sharma',
    email: 'aarav@example.com',
    countryCode: '+91',
    phone: '9876543210',
    password: 'StrongP@ss1',
    confirmPassword: 'StrongP@ss1',
  };
  assert.equal(registerSchema.safeParse(valid).success, true);
  assert.equal(registerSchema.safeParse({ ...valid, password: 'weak' }).success, false);
  assert.equal(
    registerSchema.safeParse({ ...valid, confirmPassword: 'OtherP@ss1' }).success,
    false,
  );
  assert.equal(registerSchema.safeParse({ ...valid, countryCode: '91' }).success, false);
  assert.equal(registerSchema.safeParse({ ...valid, phone: '123' }).success, false);
  assert.equal(registerSchema.safeParse({ ...valid, email: 'bad-email' }).success, false);
});

test('forgotPasswordSchema and resetPasswordSchema validate inputs properly', () => {
  assert.equal(forgotPasswordSchema.safeParse({ email: 'user@example.com' }).success, true);
  assert.equal(forgotPasswordSchema.safeParse({ email: 'invalid' }).success, false);
  assert.equal(
    resetPasswordSchema.safeParse({ password: 'NewStrongP@ss2', confirmPassword: 'NewStrongP@ss2' })
      .success,
    true,
  );
  assert.equal(
    resetPasswordSchema.safeParse({ password: 'NewStrongP@ss2', confirmPassword: 'MismatchP@ss2' })
      .success,
    false,
  );
});

test('readCookieValue parses CSRF cookie accurately and sanitizeRedirectPath blocks open redirects', () => {
  assert.equal(
    readCookieValue('souvenir_csrf_token', 'a=1; souvenir_csrf_token=tok_123; b=2'),
    'tok_123',
  );
  assert.equal(readCookieValue('missing', 'a=1'), null);

  assert.equal(sanitizeRedirectPath('/account'), '/account');
  assert.equal(sanitizeRedirectPath('https://evil.example.com'), '/account');
  assert.equal(sanitizeRedirectPath('//evil.example.com'), '/account');
  assert.equal(sanitizeRedirectPath('/\\evil.example.com'), '/account');
  assert.equal(sanitizeRedirectPath(null), '/account');
});

test('auth store and API client never use localStorage, sessionStorage, or indexedDB', () => {
  const storeSource = fs.readFileSync(path.join(authDir, 'auth.store.ts'), 'utf8');
  const clientSource = fs.readFileSync(
    path.resolve(authDir, '..', '..', 'lib', 'api-client.ts'),
    'utf8',
  );
  for (const forbidden of ['localStorage', 'sessionStorage', 'indexedDB']) {
    assert.equal(storeSource.includes(forbidden), false, `auth.store.ts must not use ${forbidden}`);
    assert.equal(
      clientSource.includes(forbidden),
      false,
      `api-client.ts must not use ${forbidden}`,
    );
  }
});

test('login-form never persists plaintext passwords in localStorage (AUD-002)', () => {
  const loginFormSource = fs.readFileSync(
    path.join(authDir, 'components', 'login-form.tsx'),
    'utf8',
  );
  assert.equal(loginFormSource.includes('password: values.password'), false);
  assert.equal(loginFormSource.includes('password: typeof rec.password'), false);
  assert.equal(loginFormSource.includes("setValue('password', saved.password"), false);
  assert.equal(loginFormSource.includes("if ('password' in rec)"), true);
  assert.equal(loginFormSource.includes('autoComplete="current-password"'), true);
});
