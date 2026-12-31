import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { WORKSPACE_NAV_ITEMS } from '../../config/navigation.ts';
import {
  AI_TASK_OPTIONS,
  STARTER_PROMPTS,
  markdownToTiptapNodes,
  validateSafeMermaid,
} from './utils.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('workspace navigation includes AI Assistant route', () => {
  const item = WORKSPACE_NAV_ITEMS.find((i) => i.id === 'assistant');
  assert.ok(item);
  assert.equal(item.href, '/assistant');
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

test('starter prompts and task options are populated and renderer avoids dangerouslySetInnerHTML', () => {
  assert.ok(AI_TASK_OPTIONS.length >= 10);
  assert.ok(STARTER_PROMPTS.length >= 6);

  const rendererSrc = fs.readFileSync(
    path.join(__dirname, 'components/response-renderer.tsx'),
    'utf8',
  );
  assert.equal(rendererSrc.includes('dangerouslySetInnerHTML'), false);
});
