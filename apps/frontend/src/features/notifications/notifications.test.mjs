import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('notifications feature uses shared skeletons, mutation loading buttons, and live events', () => {
  const bellSrc = fs.readFileSync(
    path.join(__dirname, 'components/notifications-bell.tsx'),
    'utf8',
  );
  const viewSrc = fs.readFileSync(
    path.join(__dirname, 'components/notifications-view.tsx'),
    'utf8',
  );

  assert.equal(bellSrc.includes('ListRowsSkeleton'), true);
  assert.equal(bellSrc.includes('WORKSPACE_DATA_CHANGED_EVENT'), true);
  assert.equal(bellSrc.includes('loading={markingAll}'), true);
  assert.equal(viewSrc.includes('ListRowsSkeleton'), true);
  assert.equal(viewSrc.includes('loading={markingAll}'), true);
  assert.equal(viewSrc.includes('loading={isBusy}'), true);
  assert.equal(viewSrc.includes('role="alert"'), true);
});
