import test from 'node:test';
import assert from 'node:assert/strict';

import { CanvasHistoryManager } from './canvas-history.ts';
import {
  buildInkStrokeObject,
  buildShapeObject,
  getCombinedBoundingBox,
  hitTestInkStroke,
  objectsInLasso,
  partialEraseInkStroke,
} from './stroke-geometry.ts';
import { MemoryCanvasDraftStore } from '../persistence/canvas-draft-store.ts';
import { CanvasSaveCoordinator } from '../persistence/canvas-save-coordinator.ts';

test('buildInkStrokeObject normalizes points and preserves optional pressure', () => {
  const stroke = buildInkStrokeObject({
    notebookId: 'nb-1',
    pageId: 'pg-1',
    absPoints: [
      { xMm: 20, yMm: 30, p: 0.45 },
      { xMm: 50, yMm: 45, p: 0.85 },
    ],
    tool: 'pen',
    color: '#0f172a',
    strokeWidthMm: 2,
    opacity: 1,
    zIndex: 1,
    layer: 'above',
    pageWidthMm: 210,
    pageHeightMm: 297,
  });

  assert.equal(stroke.type, 'ink');
  assert.equal(stroke.ink?.points.length, 2);
  assert.equal(stroke.ink?.points[0]?.p, 0.45);
  assert.equal(hitTestInkStroke(stroke, { xMm: 35, yMm: 37.5 }, 3), true);
  assert.equal(hitTestInkStroke(stroke, { xMm: 120, yMm: 120 }, 3), false);
});

test('partialEraseInkStroke splits an intersected stroke into remaining sub-strokes', () => {
  const stroke = buildInkStrokeObject({
    notebookId: 'nb-1',
    pageId: 'pg-1',
    absPoints: [
      { xMm: 10, yMm: 50 },
      { xMm: 20, yMm: 50 },
      { xMm: 30, yMm: 50 },
      { xMm: 40, yMm: 50 },
      { xMm: 50, yMm: 50 },
    ],
    tool: 'pen',
    color: '#2563eb',
    strokeWidthMm: 2,
    opacity: 1,
    zIndex: 1,
    layer: 'above',
    pageWidthMm: 210,
    pageHeightMm: 297,
  });

  const result = partialEraseInkStroke(stroke, [{ xMm: 30, yMm: 50 }], 3, 210, 297);
  assert.equal(result.changed, true);
  assert.equal(result.replacements.length, 2);
});

test('buildShapeObject, objectsInLasso, and getCombinedBoundingBox work accurately', () => {
  const rect = buildShapeObject({
    notebookId: 'nb-1',
    pageId: 'pg-1',
    kind: 'rect',
    startMm: { xMm: 20, yMm: 20 },
    endMm: { xMm: 60, yMm: 50 },
    strokeColor: '#0f172a',
    strokeWidthMm: 2,
    fillColor: 'transparent',
    opacity: 1,
    zIndex: 1,
    layer: 'above',
    pageWidthMm: 210,
    pageHeightMm: 297,
  });
  const arrow = buildShapeObject({
    notebookId: 'nb-1',
    pageId: 'pg-1',
    kind: 'arrow',
    startMm: { xMm: 180, yMm: 180 },
    endMm: { xMm: 140, yMm: 150 },
    strokeColor: '#dc2626',
    strokeWidthMm: 2,
    fillColor: 'transparent',
    opacity: 1,
    zIndex: 2,
    layer: 'above',
    pageWidthMm: 210,
    pageHeightMm: 297,
  });

  assert.equal(arrow.flipX, true);
  assert.equal(arrow.flipY, true);

  const lassoed = objectsInLasso(
    [rect, arrow],
    [
      { xMm: 10, yMm: 10 },
      { xMm: 80, yMm: 10 },
      { xMm: 80, yMm: 80 },
      { xMm: 10, yMm: 80 },
    ],
  );
  assert.equal(lassoed.length, 1);
  assert.equal(lassoed[0]?.id, rect.id);

  const combined = getCombinedBoundingBox([rect, arrow]);
  assert.deepEqual(combined, { xMm: 20, yMm: 20, widthMm: 160, heightMm: 160 });
});

test('CanvasHistoryManager isolates undo/redo per page', () => {
  const history = new CanvasHistoryManager();
  const s1 = buildShapeObject({
    notebookId: 'nb-1',
    pageId: 'pg-1',
    kind: 'ellipse',
    startMm: { xMm: 10, yMm: 10 },
    endMm: { xMm: 30, yMm: 30 },
    strokeColor: '#059669',
    strokeWidthMm: 2,
    fillColor: 'transparent',
    opacity: 1,
    zIndex: 1,
    layer: 'above',
    pageWidthMm: 210,
    pageHeightMm: 297,
  });

  history.push('pg-1', []);
  assert.equal(history.canUndo('pg-1'), true);
  assert.equal(history.canUndo('pg-2'), false);

  const undone = history.undo('pg-1', [s1]);
  assert.deepEqual(undone, []);
  assert.equal(history.canRedo('pg-1'), true);

  const redone = history.redo('pg-1', []);
  assert.equal(redone?.length, 1);
});

test('CanvasSaveCoordinator handles offline persistence, reconnect sync, and 409 conflicts', async () => {
  const store = new MemoryCanvasDraftStore();
  let online = false;
  let serverRev = 1;
  let shouldConflict = false;

  const coordinator = new CanvasSaveCoordinator({
    userId: 'u-1',
    notebookId: 'nb-1',
    draftStore: store,
    debounceMs: 20,
    isOnline: () => online,
    syncToServer: async (_pageId, objects, expectedRev) => {
      if (shouldConflict) {
        const err = new Error('Canvas conflict');
        err.statusCode = 409;
        err.metadata = { currentCanvasRevision: 2, serverObjects: [] };
        throw err;
      }
      assert.equal(expectedRev, serverRev);
      serverRev += 1;
      return { canvasRevision: serverRev, objects };
    },
    fetchServerObjects: async () => [],
  });

  coordinator.registerPage('pg-1', 1, []);
  const s1 = buildShapeObject({
    notebookId: 'nb-1',
    pageId: 'pg-1',
    kind: 'rect',
    startMm: { xMm: 10, yMm: 10 },
    endMm: { xMm: 40, yMm: 40 },
    strokeColor: '#0f172a',
    strokeWidthMm: 2,
    fillColor: 'transparent',
    opacity: 1,
    zIndex: 1,
    layer: 'above',
    pageWidthMm: 210,
    pageHeightMm: 297,
  });

  // Offline edit saves to draft store without throwing.
  const offlineSnap = coordinator.enqueueChange('pg-1', [s1]);
  assert.equal(offlineSnap.status, 'offline');
  await new Promise((r) => setTimeout(r, 10));
  const draft = await store.getDraft('u-1', 'nb-1', 'pg-1');
  assert.equal(draft.ok, true);
  assert.equal(draft.ok && draft.value?.objects.length, 1);

  // Reconnect syncs automatically.
  online = true;
  coordinator.setOnline(true);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(coordinator.getSnapshot('pg-1')?.status, 'saved');
  assert.equal(coordinator.getSnapshot('pg-1')?.canvasRevision, 2);

  // 409 conflict pauses and supports resolveKeepLocal.
  shouldConflict = true;
  coordinator.enqueueChange('pg-1', []);
  await coordinator.flushPage('pg-1');
  assert.equal(coordinator.getSnapshot('pg-1')?.status, 'conflict');

  shouldConflict = false;
  serverRev = 2;
  await coordinator.resolveKeepLocal('pg-1', 2);
  assert.equal(coordinator.getSnapshot('pg-1')?.status, 'saved');
  assert.equal(coordinator.getSnapshot('pg-1')?.canvasRevision, 3);
  coordinator.dispose();
});

test('plainTextToTiptapNodes converts multiline OCR output into safe plain-text paragraphs', async () => {
  const { plainTextToTiptapNodes } = await import('./handwriting-text.ts');
  const nodes = plainTextToTiptapNodes('Hello <b>World</b>\r\nSecond line\n\nFourth line');
  assert.equal(nodes.length, 4);
  assert.deepEqual(nodes[0], {
    type: 'paragraph',
    content: [{ type: 'text', text: 'Hello <b>World</b>' }],
  });
  assert.deepEqual(nodes[2], { type: 'paragraph' });
  assert.deepEqual(plainTextToTiptapNodes('   '), []);
});
