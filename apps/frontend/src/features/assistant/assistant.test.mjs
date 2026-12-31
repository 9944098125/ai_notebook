import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { WORKSPACE_NAV_ITEMS } from '../../config/navigation.ts';
import {
  GLOBAL_AI_STARTER_PROMPTS,
  NOTEBOOK_AI_STARTER_PROMPTS,
  NOTEBOOK_AI_TASK_OPTIONS,
  markdownToTiptapNodes,
  validateSafeMermaid,
} from './utils.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('sidebar navigation does not expose obsolete /assistant route', () => {
  const item = WORKSPACE_NAV_ITEMS.find((i) => i.href === '/assistant');
  assert.equal(item, undefined);
});

test('validateSafeMermaid accepts valid diagrams and blocks unsafe markup', () => {
  assert.equal(validateSafeMermaid('flowchart TD\nA --> B'), true);
  assert.equal(validateSafeMermaid('mindmap\n  root((Notes))'), true);
  assert.equal(validateSafeMermaid('flowchart TD\n<script>alert(1)</script>'), false);
  assert.equal(validateSafeMermaid('<div>not mermaid</div>'), false);
});

test('markdownToTiptapNodes converts headings and bullets safely', () => {
  const nodes = markdownToTiptapNodes('# Summary\n- Key point one\nParagraph text');
  assert.equal(nodes.length, 3);
  assert.equal(nodes[0]?.type, 'heading');
  assert.equal(nodes[1]?.type, 'paragraph');
  assert.equal(nodes[2]?.type, 'paragraph');
});

test('dual assistant prompts/tasks exist and UI avoids dangerouslySetInnerHTML', () => {
  assert.ok(GLOBAL_AI_STARTER_PROMPTS.length >= 4);
  assert.ok(NOTEBOOK_AI_TASK_OPTIONS.length >= 10);
  assert.ok(NOTEBOOK_AI_STARTER_PROMPTS.length >= 6);

  const rendererSrc = fs.readFileSync(
    path.join(__dirname, 'components/response-renderer.tsx'),
    'utf8',
  );
  const globalPopupSrc = fs.readFileSync(
    path.join(__dirname, 'components/global-assistant-popup.tsx'),
    'utf8',
  );
  const notebookDrawerSrc = fs.readFileSync(
    path.join(__dirname, 'components/notebook-assistant-drawer.tsx'),
    'utf8',
  );

  assert.equal(rendererSrc.includes('dangerouslySetInnerHTML'), false);
  assert.equal(globalPopupSrc.includes('dangerouslySetInnerHTML'), false);
  assert.equal(notebookDrawerSrc.includes('dangerouslySetInnerHTML'), false);
  assert.equal(globalPopupSrc.includes("scope: 'global'"), true);
  assert.equal(notebookDrawerSrc.includes("scope: 'notebook'"), true);
});

test('notebook assistant mutations require explicit confirmation and voice controls support cancellation', () => {
  const notebookDrawerSrc = fs.readFileSync(
    path.join(__dirname, 'components/notebook-assistant-drawer.tsx'),
    'utf8',
  );
  const voiceControlsSrc = fs.readFileSync(
    path.join(__dirname, 'components/voice-controls.tsx'),
    'utf8',
  );

  // Mutations require confirmation dialog and preserve content on cancel/error
  assert.equal(notebookDrawerSrc.includes('setPendingMutation(null)'), true);
  assert.equal(notebookDrawerSrc.includes('Confirm {pendingMutation.mode} on active page'), true);
  assert.equal(
    notebookDrawerSrc.includes('Could not apply change to editor; original content was preserved.'),
    true,
  );

  // STT returns editable text via onTranscribed without auto-sending, and enforces max duration
  assert.equal(voiceControlsSrc.includes('MAX_RECORDING_DURATION_MS'), true);
  assert.equal(voiceControlsSrc.includes('onTranscribed(res.text)'), true);

  // TTS supports AbortController cancellation during loading/playback
  assert.equal(voiceControlsSrc.includes('AbortController'), true);
  assert.equal(voiceControlsSrc.includes('Cancel audio generation'), true);
});
