import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildNotebooksQueryString } from '../notebooks/constants.ts';
import { validateCoverFile } from '../notebooks/schemas.ts';
import { validateAvatarSelection } from '../settings/schemas.ts';

const here = path.dirname(fileURLToPath(import.meta.url));

test('asset API client exposes centralized upload, list, and retrieval endpoints safely', () => {
  const apiSrc = fs.readFileSync(path.join(here, 'api.ts'), 'utf8');
  assert.ok(apiSrc.includes('/assets/upload?'));
  assert.ok(apiSrc.includes("'/assets'"));
  assert.ok(apiSrc.includes('/assets/${encodeURIComponent(assetId)}'));
});

test('frontend avatar and notebook cover upload flows integrate cleanly with error & replacement handling', () => {
  const settingsApiSrc = fs.readFileSync(path.join(here, '../settings/api.ts'), 'utf8');
  assert.ok(settingsApiSrc.includes("'/users/me/avatar'"));
  assert.ok(settingsApiSrc.includes("method: 'DELETE'"));

  const notebooksApiSrc = fs.readFileSync(path.join(here, '../notebooks/api.ts'), 'utf8');
  assert.ok(notebooksApiSrc.includes("'/notebooks/with-cover'"));
  assert.ok(notebooksApiSrc.includes('/notebooks/${encodeURIComponent(notebookId)}/cover'));
  assert.ok(notebooksApiSrc.includes("method: 'DELETE'"));

  // Existing validation rules match backend centralized asset caps (5 MB, JPEG/PNG/WebP)
  assert.equal(validateAvatarSelection({ type: 'image/png', size: 1024 }), null);
  assert.ok(validateAvatarSelection({ type: 'image/gif', size: 1024 }));
  assert.equal(validateCoverFile({ type: 'image/webp', size: 2048 }), null);
  assert.ok(validateCoverFile({ type: 'image/webp', size: 6 * 1024 * 1024 }));
  assert.ok(buildNotebooksQueryString({ search: 'notes' }).includes('search=notes'));
});
