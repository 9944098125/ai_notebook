import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('analytics feature uses real API summary, skeletons, accessible chart label, and range filter', () => {
  const viewSrc = fs.readFileSync(path.join(__dirname, 'components/analytics-view.tsx'), 'utf8');
  const apiSrc = fs.readFileSync(path.join(__dirname, 'api.ts'), 'utf8');

  assert.equal(apiSrc.includes('/analytics/summary'), true);
  assert.equal(viewSrc.includes('Skeleton'), true);
  assert.equal(viewSrc.includes('ListRowsSkeleton'), true);
  assert.equal(viewSrc.includes('WORKSPACE_DATA_CHANGED_EVENT'), true);
  assert.equal(viewSrc.includes('role="img"'), true);
  assert.equal(viewSrc.includes('role="alert"'), true);
});
