import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { MemoryDraftStore } from '../persistence/draft-store.ts';
import { PageSaveCoordinator } from '../persistence/save-coordinator.ts';
import {
  formatVersionBadgeLabel,
  isRevisionConflictError,
  mergeVersionSummaries,
  validateCheckpointLabel,
} from './version-helpers.ts';

const here = path.dirname(fileURLToPath(import.meta.url));

function docWithText(text) {
  return {
    type: 'doc',
    version: 1,
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function makeServerPage(overrides = {}) {
  return {
    id: 'p1',
    notebookId: 'nb1',
    title: 'Notes',
    pageNumber: 1,
    templateId: 'blank',
    documentVersion: 1,
    revision: 1,
    width: 210,
    height: 297,
    unit: 'mm',
    orientation: 'portrait',
    backgroundType: 'plain',
    backgroundColor: '#fdfcf9',
    showPageNumber: true,
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
    document: docWithText('initial'),
    ...overrides,
  };
}

test('validateCheckpointLabel enforces required non-empty bounded strings', () => {
  assert.ok(validateCheckpointLabel(''));
  assert.ok(validateCheckpointLabel('   '));
  assert.ok(validateCheckpointLabel('a'.repeat(121)));
  assert.equal(validateCheckpointLabel('  Before Exam Review  '), null);
});

test('formatVersionBadgeLabel and mergeVersionSummaries format and deduplicate accurately', () => {
  assert.equal(formatVersionBadgeLabel('named', 'checkpoint'), 'Checkpoint');
  assert.equal(formatVersionBadgeLabel('automatic', 'pre_restore'), 'Before restore');
  assert.equal(formatVersionBadgeLabel('automatic', 'settings_change'), 'Settings');
  assert.equal(formatVersionBadgeLabel('automatic', 'auto_edit'), 'Auto');

  const merged = mergeVersionSummaries([{ id: 'v2' }, { id: 'v1' }], [{ id: 'v1' }, { id: 'v0' }]);
  assert.deepEqual(
    merged.map((v) => v.id),
    ['v2', 'v1', 'v0'],
  );

  assert.equal(isRevisionConflictError({ statusCode: 409 }), true);
  assert.equal(isRevisionConflictError({ code: 'CONFLICT' }), true);
  assert.equal(isRevisionConflictError({ statusCode: 400 }), false);
});

test('VersionReadOnlyPreview remains strictly read-only and never enables editing', () => {
  const source = fs.readFileSync(path.join(here, 'version-preview.tsx'), 'utf8');
  assert.ok(source.includes('editable: false'));
  assert.ok(source.includes('editor.setEditable(false)'));
  assert.ok(source.includes('emitUpdate: false'));
});

test('restoration updates coordinator revision, clears stale drafts, and prevents stale autosave overwrite', async () => {
  const store = new MemoryDraftStore();
  let serverCalls = 0;

  const coord = new PageSaveCoordinator({
    userId: 'u1',
    notebookId: 'nb1',
    draftStore: store,
    debounceMs: 25,
    saveToServer: async (id, doc, expectedRevision) => {
      serverCalls += 1;
      return makeServerPage({ id, revision: expectedRevision + 1, document: doc });
    },
    fetchServerPage: async () => makeServerPage({ revision: 4 }),
  });

  coord.registerPage('p1', 'Notes', 3, 1, docWithText('current'));
  // Simulate an un-flushed edit queued before restore
  coord.enqueueEdit('p1', docWithText('stale queued edit'));
  assert.equal(coord.getSnapshot('p1')?.hasUnsavedChanges, true);

  // Restore completes on server as revision 4 with restored content
  const restoredPage = makeServerPage({
    revision: 4,
    document: docWithText('restored historical text'),
  });
  await coord.resolveKeepServer('p1', restoredPage);

  // Wait past debounce window: stale edit must NOT fire a save request!
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(serverCalls, 0);
  assert.equal(coord.getSnapshot('p1')?.serverRevision, 4);
  assert.equal(coord.getSnapshot('p1')?.hasUnsavedChanges, false);

  const remainingDraft = await store.getDraft('u1', 'nb1', 'p1');
  assert.deepEqual(remainingDraft, { ok: true, value: null });

  // Subsequent edit after restoration autosaves cleanly using revision 4 -> 5
  coord.enqueueEdit('p1', docWithText('new edit after restore'));
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(serverCalls, 1);
  assert.equal(coord.getSnapshot('p1')?.serverRevision, 5);

  coord.disposeAll();
});
