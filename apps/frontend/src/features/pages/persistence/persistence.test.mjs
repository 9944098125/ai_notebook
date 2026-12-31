import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildDraftKey,
  cleanupSyncedUserDrafts,
  countUnsyncedLocalDrafts,
  MemoryDraftStore,
} from './draft-store.ts';
import {
  computeBackoffMs,
  extractDocumentPreviewText,
  isConflictError,
  isTransientSaveError,
  PageSaveCoordinator,
} from './save-coordinator.ts';

function docWithText(text) {
  return {
    type: 'doc',
    version: 1,
    content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }],
  };
}

function makeServerPage(overrides = {}) {
  return {
    id: 'p1',
    notebookId: 'nb1',
    title: 'Page 1',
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

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

test('rapid typing coalesces into one debounced save request and ignores unchanged docs', async () => {
  const draftStore = new MemoryDraftStore();
  const savedCalls = [];
  const states = [];
  const coord = new PageSaveCoordinator({
    userId: 'u1',
    notebookId: 'nb1',
    draftStore,
    debounceMs: 40,
    saveToServer: async (pageId, doc, expectedRevision) => {
      savedCalls.push({ pageId, doc, expectedRevision });
      return makeServerPage({ id: pageId, revision: expectedRevision + 1, document: doc });
    },
    fetchServerPage: async (pageId) => makeServerPage({ id: pageId }),
    onStateChange: (snap) => states.push(snap.status),
  });

  coord.registerPage('p1', 'Page 1', 1, 1, docWithText('initial'));

  coord.enqueueEdit('p1', docWithText('initial'));
  await delay(60);
  assert.equal(savedCalls.length, 0);

  for (let i = 1; i <= 5; i += 1) {
    coord.enqueueEdit('p1', docWithText(`edit-${i}`));
  }
  await delay(80);
  assert.equal(savedCalls.length, 1);
  assert.equal(savedCalls[0].expectedRevision, 1);
  assert.equal(extractDocumentPreviewText(savedCalls[0].doc), 'edit-5');
  assert.equal(coord.getSnapshot('p1')?.serverRevision, 2);
  assert.equal(coord.getSnapshot('p1')?.status, 'saved');
  assert.equal(coord.getSnapshot('p1')?.hasUnsavedChanges, false);
  assert.ok(states.includes('dirty') && states.includes('saving') && states.includes('saved'));

  const draftAfter = await draftStore.getDraft('u1', 'nb1', 'p1');
  assert.equal(draftAfter.ok, true);
  assert.equal(draftAfter.value, null);

  coord.disposeAll();
});

test('in-flight save never marks newer edits as saved and serializes per page', async () => {
  const draftStore = new MemoryDraftStore();
  let concurrent = 0;
  let maxConcurrent = 0;
  const calls = [];
  let releaseFirst;

  const coord = new PageSaveCoordinator({
    userId: 'u1',
    notebookId: 'nb1',
    draftStore,
    debounceMs: 1000,
    saveToServer: async (pageId, doc, expectedRevision) => {
      concurrent += 1;
      maxConcurrent = Math.max(maxConcurrent, concurrent);
      calls.push({ text: extractDocumentPreviewText(doc), expectedRevision });
      if (calls.length === 1) {
        await new Promise((r) => {
          releaseFirst = r;
        });
      }
      concurrent -= 1;
      return makeServerPage({ id: pageId, revision: expectedRevision + 1, document: doc });
    },
    fetchServerPage: async (pageId) => makeServerPage({ id: pageId }),
  });

  coord.registerPage('p1', 'Page 1', 1, 1, docWithText('start'));
  coord.enqueueEdit('p1', docWithText('v1'));
  const flushPromise = coord.flushPage('p1');
  await delay(15);

  coord.enqueueEdit('p1', docWithText('v2'));
  releaseFirst();
  await flushPromise;
  await delay(30);

  assert.equal(maxConcurrent, 1);
  assert.deepEqual(calls, [
    { text: 'v1', expectedRevision: 1 },
    { text: 'v2', expectedRevision: 2 },
  ]);
  assert.equal(coord.getSnapshot('p1')?.serverRevision, 3);
  assert.equal(coord.getSnapshot('p1')?.status, 'saved');
  coord.disposeAll();
});

test('separate pages save independently without blocking one another', async () => {
  const draftStore = new MemoryDraftStore();
  let releaseA;
  let p2Saved = false;

  const coord = new PageSaveCoordinator({
    userId: 'u1',
    notebookId: 'nb1',
    draftStore,
    debounceMs: 1000,
    saveToServer: async (pageId, doc, expectedRevision) => {
      if (pageId === 'p1') {
        await new Promise((r) => {
          releaseA = r;
        });
      } else {
        p2Saved = true;
      }
      return makeServerPage({ id: pageId, revision: expectedRevision + 1, document: doc });
    },
    fetchServerPage: async (pageId) => makeServerPage({ id: pageId }),
  });

  coord.registerPage('p1', 'Page 1', 1, 1, docWithText('a0'));
  coord.registerPage('p2', 'Page 2', 1, 1, docWithText('b0'));

  coord.enqueueEdit('p1', docWithText('a1'));
  coord.enqueueEdit('p2', docWithText('b1'));

  const p1Flush = coord.flushPage('p1');
  await coord.flushPage('p2');

  assert.equal(p2Saved, true);
  assert.equal(coord.getSnapshot('p2')?.status, 'saved');
  assert.equal(coord.getSnapshot('p1')?.status, 'saving');

  releaseA();
  await p1Flush;
  assert.equal(coord.getSnapshot('p1')?.status, 'saved');
  coord.disposeAll();
});

test('draft store enforces user isolation, sequence ordering, corrupt cleanup, and storage failure handling', async () => {
  const store = new MemoryDraftStore();

  await store.saveDraft({
    userId: 'alice',
    notebookId: 'nb1',
    pageId: 'p1',
    title: 'Secret',
    document: docWithText('alice private'),
    documentVersion: 1,
    baseRevision: 1,
    localSequence: 3,
    updatedAt: '2026-12-30T10:00:00.000Z',
    syncStatus: 'unsynced',
  });

  const kept = await store.saveDraft({
    userId: 'alice',
    notebookId: 'nb1',
    pageId: 'p1',
    title: 'Old',
    document: docWithText('stale'),
    documentVersion: 1,
    baseRevision: 1,
    localSequence: 2,
    updatedAt: '2026-12-30T09:59:00.000Z',
    syncStatus: 'unsynced',
  });
  assert.equal(kept.ok, true);
  if (kept.ok) assert.equal(extractDocumentPreviewText(kept.value.document), 'alice private');

  const syncedOld = await store.markDraftSynced('alice', 'nb1', 'p1', 2, 2);
  assert.deepEqual(syncedOld, { ok: true, value: false });

  const bobRead = await store.getDraft('bob', 'nb1', 'p1');
  assert.deepEqual(bobRead, { ok: true, value: null });
  await store.clearAllDraftsForUser('bob');
  const aliceStillHas = await store.getDraft('alice', 'nb1', 'p1');
  assert.equal(aliceStillHas.ok && aliceStillHas.value?.localSequence, 3);

  store.seedCorruptRecord(buildDraftKey('alice', 'nb1', 'corrupt'), { bad: true });
  const corruptRead = await store.getDraft('alice', 'nb1', 'corrupt');
  assert.deepEqual(corruptRead, { ok: true, value: null });

  store.injectFailure('quota_exceeded');
  const coord = new PageSaveCoordinator({
    userId: 'alice',
    notebookId: 'nb1',
    draftStore: store,
    debounceMs: 5000,
    saveToServer: async (id, doc, rev) => makeServerPage({ id, revision: rev + 1, document: doc }),
    fetchServerPage: async (id) => makeServerPage({ id }),
  });
  coord.registerPage('p1', 'Page 1', 1, 1, docWithText('start'));
  coord.enqueueEdit('p1', docWithText('edited'));
  await delay(20);
  assert.match(coord.getSnapshot('p1')?.storageWarning ?? '', /quota_exceeded/i);
  coord.disposeAll();
});

test('offline editing preserves drafts and resumes cleanly on reconnect', async () => {
  const store = new MemoryDraftStore();
  let online = false;
  let calls = 0;

  const coord = new PageSaveCoordinator({
    userId: 'u1',
    notebookId: 'nb1',
    draftStore: store,
    debounceMs: 20,
    isOnline: () => online,
    saveToServer: async (id, doc, rev) => {
      calls += 1;
      return makeServerPage({ id, revision: rev + 1, document: doc });
    },
    fetchServerPage: async (id) => makeServerPage({ id }),
  });

  coord.registerPage('p1', 'Page 1', 1, 1, docWithText('base'));
  coord.enqueueEdit('p1', docWithText('offline note'));
  await delay(50);

  assert.equal(calls, 0);
  assert.equal(coord.getSnapshot('p1')?.status, 'offline');
  const savedOffline = await store.getDraft('u1', 'nb1', 'p1');
  assert.equal(savedOffline.ok && savedOffline.value?.syncStatus, 'unsynced');

  online = true;
  coord.setOnline(true);
  await delay(40);
  assert.equal(calls, 1);
  assert.equal(coord.getSnapshot('p1')?.status, 'saved');
  coord.disposeAll();
});

test('transient errors retry with exponential backoff while permanent 4xx errors stop immediately', async () => {
  assert.equal(isTransientSaveError({ statusCode: 503 }), true);
  assert.equal(isTransientSaveError({ statusCode: 429 }), true);
  assert.equal(isTransientSaveError(new TypeError('Failed to fetch')), true);
  assert.equal(isTransientSaveError({ statusCode: 400 }), false);
  assert.equal(isTransientSaveError({ statusCode: 403 }), false);
  assert.equal(isTransientSaveError({ statusCode: 409 }), false);
  assert.equal(isConflictError({ statusCode: 409 }), true);
  assert.ok(computeBackoffMs(2, 100, 1000, () => 0.5) >= 200);

  const store = new MemoryDraftStore();
  let transientCalls = 0;
  const transientCoord = new PageSaveCoordinator({
    userId: 'u1',
    notebookId: 'nb1',
    draftStore: store,
    debounceMs: 10,
    retryBaseMs: 20,
    retryCapMs: 50,
    maxRetries: 2,
    random: () => 0,
    saveToServer: async (id, doc, rev) => {
      transientCalls += 1;
      if (transientCalls === 1) throw { statusCode: 503, message: 'Unavailable' };
      return makeServerPage({ id, revision: rev + 1, document: doc });
    },
    fetchServerPage: async (id) => makeServerPage({ id }),
  });
  transientCoord.registerPage('p1', 'Page 1', 1, 1, docWithText('0'));
  transientCoord.enqueueEdit('p1', docWithText('retry-ok'));
  await delay(80);
  assert.equal(transientCalls, 2);
  assert.equal(transientCoord.getSnapshot('p1')?.status, 'saved');
  transientCoord.disposeAll();

  let permCalls = 0;
  const permCoord = new PageSaveCoordinator({
    userId: 'u1',
    notebookId: 'nb1',
    draftStore: store,
    debounceMs: 10,
    retryBaseMs: 10,
    maxRetries: 3,
    saveToServer: async () => {
      permCalls += 1;
      throw { statusCode: 400, message: 'Invalid document' };
    },
    fetchServerPage: async (id) => makeServerPage({ id }),
  });
  permCoord.registerPage('p1', 'Page 1', 1, 1, docWithText('0'));
  permCoord.enqueueEdit('p1', docWithText('bad'));
  await delay(80);
  assert.equal(permCalls, 1);
  assert.equal(permCoord.getSnapshot('p1')?.status, 'error');
  permCoord.disposeAll();
});

test('HTTP 409 conflict halts retries, preserves draft, and supports Keep Local & Keep Server', async () => {
  const store = new MemoryDraftStore();
  let saveCalls = 0;
  const serverLatest = makeServerPage({
    id: 'p1',
    revision: 3,
    document: docWithText('from other tab'),
  });

  const coord = new PageSaveCoordinator({
    userId: 'u1',
    notebookId: 'nb1',
    draftStore: store,
    debounceMs: 10,
    saveToServer: async (id, doc, expectedRevision) => {
      saveCalls += 1;
      if (expectedRevision < 3) {
        throw {
          statusCode: 409,
          code: 'CONFLICT',
          message: 'Revision mismatch',
          metadata: { currentRevision: 3, expectedRevision },
        };
      }
      return makeServerPage({ id, revision: expectedRevision + 1, document: doc });
    },
    fetchServerPage: async () => serverLatest,
  });

  coord.registerPage('p1', 'Page 1', 1, 1, docWithText('start'));
  coord.enqueueEdit('p1', docWithText('local edit'));
  await delay(60);

  assert.equal(saveCalls, 1);
  assert.equal(coord.getSnapshot('p1')?.status, 'conflict');
  assert.equal(coord.getSnapshot('p1')?.conflict?.currentRevision, 3);
  const storedDraft = await store.getDraft('u1', 'nb1', 'p1');
  assert.equal(storedDraft.ok && storedDraft.value?.syncStatus, 'conflict');

  const keptLocal = await coord.resolveKeepLocal('p1', 3);
  assert.equal(keptLocal?.revision, 4);
  assert.equal(coord.getSnapshot('p1')?.status, 'saved');

  await coord.restoreLocalDraft('p1', docWithText('recovered'), 2, serverLatest);
  assert.equal(coord.getSnapshot('p1')?.status, 'conflict');

  await coord.resolveKeepServer('p1', serverLatest);
  assert.equal(coord.getSnapshot('p1')?.status, 'saved');
  assert.equal(coord.getSnapshot('p1')?.serverRevision, 3);
  const afterDiscard = await store.getDraft('u1', 'nb1', 'p1');
  assert.deepEqual(afterDiscard, { ok: true, value: null });

  coord.disposeAll();
});

test('logout preserves unsynchronized/conflict drafts, cleans synced drafts, isolates users, and handles storage failures safely', async () => {
  const store = new MemoryDraftStore();

  await store.saveDraft({
    userId: 'user-a',
    notebookId: 'nb1',
    pageId: 'p-unsynced',
    title: 'Offline Note',
    document: docWithText('alice offline work'),
    documentVersion: 1,
    baseRevision: 2,
    localSequence: 1,
    updatedAt: '2026-12-30T10:00:00.000Z',
    syncStatus: 'unsynced',
  });
  await store.saveDraft({
    userId: 'user-a',
    notebookId: 'nb1',
    pageId: 'p-conflict',
    title: 'Conflicted Note',
    document: docWithText('alice conflict work'),
    documentVersion: 1,
    baseRevision: 2,
    localSequence: 1,
    updatedAt: '2026-12-30T10:01:00.000Z',
    syncStatus: 'conflict',
  });
  await store.saveDraft({
    userId: 'user-a',
    notebookId: 'nb1',
    pageId: 'p-synced',
    title: 'Synced Note',
    document: docWithText('already saved'),
    documentVersion: 1,
    baseRevision: 3,
    localSequence: 1,
    updatedAt: '2026-12-30T10:02:00.000Z',
    syncStatus: 'synced',
  });
  await store.saveDraft({
    userId: 'user-b',
    notebookId: 'nb1',
    pageId: 'p-unsynced',
    title: 'Bob Note',
    document: docWithText('bob offline work'),
    documentVersion: 1,
    baseRevision: 1,
    localSequence: 1,
    updatedAt: '2026-12-30T10:03:00.000Z',
    syncStatus: 'unsynced',
  });

  // Strict per-user counting before logout.
  assert.equal(await countUnsyncedLocalDrafts('user-a', store), 2);
  assert.equal(await countUnsyncedLocalDrafts('user-b', store), 1);

  // User A logs out: only synced draft removed; unsynced & conflict preserved; User B untouched.
  await cleanupSyncedUserDrafts('user-a', store);

  assert.deepEqual(await store.getDraft('user-a', 'nb1', 'p-synced'), { ok: true, value: null });

  const aUnsynced = await store.getDraft('user-a', 'nb1', 'p-unsynced');
  assert.equal(
    aUnsynced.ok && extractDocumentPreviewText(aUnsynced.value?.document),
    'alice offline work',
  );

  const aConflict = await store.getDraft('user-a', 'nb1', 'p-conflict');
  assert.equal(aConflict.ok && aConflict.value?.syncStatus, 'conflict');

  // Switching to User B: cannot see User A's conflict or unsynced drafts.
  assert.deepEqual(await store.getDraft('user-b', 'nb1', 'p-conflict'), { ok: true, value: null });
  const bOwn = await store.getDraft('user-b', 'nb1', 'p-unsynced');
  assert.equal(bOwn.ok && extractDocumentPreviewText(bOwn.value?.document), 'bob offline work');

  // User B logs out -> User A's drafts remain recoverable on re-login.
  await cleanupSyncedUserDrafts('user-b', store);
  const aRecoveredList = await store.listUnsyncedForUser('user-a');
  assert.equal(aRecoveredList.ok ? aRecoveredList.value.length : 0, 2);

  // Failed IndexedDB operations never crash logout cleanup or counting.
  store.injectFailure('transaction_failed');
  await assert.doesNotReject(() => cleanupSyncedUserDrafts('user-a', store));
  store.injectFailure('unavailable');
  assert.equal(await countUnsyncedLocalDrafts('user-a', store), 0);
});
