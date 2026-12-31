import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const frontendRoot = path.resolve(import.meta.dirname, '..', '..');

test('apps/frontend/.env.example contains only NEXT_PUBLIC_ keys', () => {
  const envExamplePath = path.join(frontendRoot, '.env.example');
  const lines = fs.readFileSync(envExamplePath, 'utf8').split(/\r?\n/);
  const keys = lines
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => line.slice(0, line.indexOf('=')).trim());

  assert.ok(keys.length >= 3, 'Expected at least 3 public environment keys');
  for (const key of keys) {
    assert.ok(
      key.startsWith('NEXT_PUBLIC_'),
      `Non-public variable "${key}" must not appear in frontend .env.example`,
    );
  }
});

test('apps/frontend/.env contains only browser-safe NEXT_PUBLIC_ keys', () => {
  const envPath = path.join(frontendRoot, '.env');
  if (!fs.existsSync(envPath)) {
    return;
  }
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  const keys = lines
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => line.slice(0, line.indexOf('=')).trim());

  assert.ok(keys.includes('NEXT_PUBLIC_APP_NAME'));
  assert.ok(keys.includes('NEXT_PUBLIC_APP_URL'));
  assert.ok(keys.includes('NEXT_PUBLIC_API_URL'));
  for (const key of keys) {
    assert.ok(
      key.startsWith('NEXT_PUBLIC_'),
      `Non-public variable "${key}" must not be placed in frontend .env`,
    );
  }
});
