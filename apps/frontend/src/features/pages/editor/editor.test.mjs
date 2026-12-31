import assert from 'node:assert/strict';
import { test } from 'node:test';
import { history, redo, undo } from '@tiptap/pm/history';
import { Schema } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';

import { pruneDeletedPageStates, swapOrCreatePageState } from './history.ts';
import {
  convertLegacySectionsToTiptap,
  ensureValidTiptapDoc,
  isEmptyTiptapDoc,
  isSafeHttpUrl,
  normalizeLinkUrl,
  serializeEditorDoc,
} from './utils.ts';

const testSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'text*' },
    text: { group: 'inline' },
  },
});

function makeDoc(text) {
  return testSchema.node('doc', null, [
    testSchema.node('paragraph', null, text ? [testSchema.text(text)] : []),
  ]);
}

function appendText(state, text) {
  const tr = state.tr.insertText(text, state.doc.content.size - 1);
  return state.apply(tr);
}

function runCommand(state, cmd) {
  let next = state;
  cmd(state, (tr) => {
    next = state.apply(tr);
  });
  return next;
}

test('isSafeHttpUrl and normalizeLinkUrl allow only http/https and block unsafe schemes', () => {
  assert.equal(isSafeHttpUrl('https://souvenir.app'), true);
  assert.equal(isSafeHttpUrl('http://localhost:3000'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,hi'), false);
  assert.equal(isSafeHttpUrl('vbscript:x'), false);

  assert.equal(normalizeLinkUrl('example.com/page'), 'https://example.com/page');
  assert.equal(normalizeLinkUrl('https://example.com'), 'https://example.com');
  assert.equal(normalizeLinkUrl('javascript:void(0)'), null);
  assert.equal(normalizeLinkUrl('   '), null);
});

test('convertLegacySectionsToTiptap converts Cornell/Meeting/Schedule templates into editable Tiptap nodes', () => {
  const doc = convertLegacySectionsToTiptap([
    { id: 'meta', kind: 'meta', label: 'Meeting Info', items: ['Date', 'Attendees'] },
    { id: 'cols', kind: 'columns', label: 'Cornell', columns: ['Cues', 'Notes'] },
    { id: 'todo', kind: 'checklist', label: 'Actions', items: ['Ship PR'] },
    { id: 'sched', kind: 'schedule', label: 'Day', items: ['09:00', '10:00'] },
    { id: 'sum', kind: 'region', label: 'Summary' },
  ]);

  assert.equal(doc.type, 'doc');
  assert.equal(doc.version, 1);
  assert.ok(doc.content.some((n) => n.type === 'table'));
  assert.ok(doc.content.some((n) => n.type === 'bulletList'));
  assert.ok(doc.content.some((n) => n.type === 'heading'));
});

test('ensureValidTiptapDoc handles empty, malformed, legacy, and valid documents safely', () => {
  const fromNull = ensureValidTiptapDoc(null);
  assert.equal(fromNull.type, 'doc');
  assert.equal(isEmptyTiptapDoc(fromNull), true);

  const fromMalformed = ensureValidTiptapDoc({ type: 'doc', content: [{ type: 'iframe' }] });
  assert.equal(isEmptyTiptapDoc(fromMalformed), true);

  const fromValid = ensureValidTiptapDoc({
    type: 'doc',
    version: 2,
    content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Title' }] }],
  });
  assert.equal(fromValid.version, 2);
  assert.equal(fromValid.content[0]?.type, 'heading');
  assert.equal(isEmptyTiptapDoc(fromValid), false);

  const serialized = serializeEditorDoc({ type: 'doc', content: [] }, 3);
  assert.deepEqual(serialized, { type: 'doc', version: 3, content: [] });
});

test('per-page ProseMirror EditorState history isolation prevents cross-page undo/redo bleed', () => {
  const cache = new Map();
  const basePlugins = [history()];

  const createFresh = (doc) => EditorState.create({ doc, plugins: basePlugins });

  // 1. Open Page A and edit it.
  let active = createFresh(makeDoc('Alpha'));
  cache.set('page-a', active);
  active = appendText(active, ' edit1');
  assert.equal(active.doc.textContent, 'Alpha edit1');

  // 2. Switch to Page B (fresh isolated history stack).
  const swapToB = swapOrCreatePageState(cache, {
    prevPageId: 'page-a',
    prevState: active,
    nextPageId: 'page-b',
    nextDoc: makeDoc('Beta'),
    createFreshState: createFresh,
  });
  assert.equal(swapToB.reusedFromCache, false);
  active = swapToB.nextState;

  // Undo immediately on fresh Page B must NOT touch or restore Page A content.
  active = runCommand(active, undo);
  assert.equal(active.doc.textContent, 'Beta');

  // 3. Edit Page B, then undo on Page B.
  active = appendText(active, ' change');
  assert.equal(active.doc.textContent, 'Beta change');
  active = runCommand(active, undo);
  assert.equal(active.doc.textContent, 'Beta');

  // 4. Verify Page A cached state remains completely untouched.
  assert.equal(cache.get('page-a')?.doc.textContent, 'Alpha edit1');

  // 5. Switch back to Page A — Page A retains its content and own undo stack.
  const swapBackA = swapOrCreatePageState(cache, {
    prevPageId: 'page-b',
    prevState: active,
    nextPageId: 'page-a',
    nextDoc: makeDoc('STALE_SERVER_DOC'),
    createFreshState: createFresh,
  });
  assert.equal(swapBackA.reusedFromCache, true);
  active = swapBackA.nextState;
  assert.equal(active.doc.textContent, 'Alpha edit1');

  // Redo on Page B cannot restore Page A's content; rapid switching preserves all states.
  const swapB2 = swapOrCreatePageState(cache, {
    prevPageId: 'page-a',
    prevState: active,
    nextPageId: 'page-b',
    nextDoc: makeDoc('Beta'),
    createFreshState: createFresh,
  });
  active = runCommand(swapB2.nextState, redo);
  assert.equal(active.doc.textContent, 'Beta change');

  // Undo on Page A only reverts Page A's edit.
  const swapA2 = swapOrCreatePageState(cache, {
    prevPageId: 'page-b',
    prevState: active,
    nextPageId: 'page-a',
    nextDoc: makeDoc('Alpha'),
    createFreshState: createFresh,
  });
  active = runCommand(swapA2.nextState, undo);
  assert.equal(active.doc.textContent, 'Alpha');

  // Pruning deleted pages cleans only removed entries.
  const removed = pruneDeletedPageStates(cache, ['page-a']);
  assert.equal(removed, 1);
  assert.equal(cache.has('page-a'), true);
  assert.equal(cache.has('page-b'), false);
});

test('findMatchesInDoc locates case-sensitive and case-insensitive matches accurately', async () => {
  const { findMatchesInDoc } = await import('./find-replace-extension.ts');
  const doc = makeDoc('Hello world, hello Souvenir!');

  const insensitive = findMatchesInDoc(doc, 'hello', false);
  assert.equal(insensitive.length, 2);

  const sensitive = findMatchesInDoc(doc, 'hello', true);
  assert.equal(sensitive.length, 1);
  assert.equal(sensitive[0].from > 5, true);
});

test('resolveEffectiveHeaderFooter respects inherit, custom, and none modes without overlap', async () => {
  const { resolveEffectiveHeaderFooter } = await import('../constants.ts');
  const nbHeader = { enabled: true, text: 'CS 101 Notes', align: 'left' };

  const inherited = resolveEffectiveHeaderFooter(nbHeader, {
    mode: 'inherit',
    text: '',
    align: 'left',
  });
  assert.deepEqual(inherited, { visible: true, text: 'CS 101 Notes', align: 'left' });

  const overridden = resolveEffectiveHeaderFooter(nbHeader, {
    mode: 'custom',
    text: 'Midterm Review',
    align: 'center',
  });
  assert.deepEqual(overridden, { visible: true, text: 'Midterm Review', align: 'center' });

  const hidden = resolveEffectiveHeaderFooter(nbHeader, {
    mode: 'none',
    text: 'Ignored',
    align: 'right',
  });
  assert.equal(hidden.visible, false);
});
