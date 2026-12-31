import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ENTITY_TYPE_LABELS,
  INITIAL_SEARCH_FILTERS,
  MATCH_CATEGORY_LABELS,
  PAGE_TEMPLATE_FILTER_OPTIONS,
  buildSearchQueryString,
  hasActiveSearchFilters,
} from './utils.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('buildSearchQueryString formats filters, tags, dates, and pagination deterministically', () => {
  const qs = buildSearchQueryString({
    ...INITIAL_SEARCH_FILTERS,
    q: '  react hooks  ',
    entityType: 'page',
    topicId: 'topic-1',
    notebookId: 'nb-1',
    pageTemplate: 'study_notes',
    tags: 'react, hooks , ',
    createdFrom: '2026-06-01',
    updatedTo: '2026-06-21',
    page: 2,
    limit: 20,
  });

  const params = new URLSearchParams(qs);
  assert.equal(params.get('q'), 'react hooks');
  assert.equal(params.get('entityType'), 'page');
  assert.equal(params.get('topicId'), 'topic-1');
  assert.equal(params.get('notebookId'), 'nb-1');
  assert.equal(params.get('pageTemplate'), 'study_notes');
  assert.equal(params.get('tags'), 'react,hooks');
  assert.equal(params.get('createdFrom'), '2026-06-01T00:00:00.000Z');
  assert.equal(params.get('updatedTo'), '2026-06-21T23:59:59.999Z');
  assert.equal(params.get('page'), '2');
  assert.equal(params.get('limit'), '20');
});

test('hasActiveSearchFilters detects active filters accurately', () => {
  assert.equal(hasActiveSearchFilters(INITIAL_SEARCH_FILTERS), false);
  assert.equal(hasActiveSearchFilters({ ...INITIAL_SEARCH_FILTERS, q: 'only query' }), false);
  assert.equal(hasActiveSearchFilters({ ...INITIAL_SEARCH_FILTERS, topicId: 't1' }), true);
  assert.equal(hasActiveSearchFilters({ ...INITIAL_SEARCH_FILTERS, tags: 'bio' }), true);
  assert.equal(
    hasActiveSearchFilters({ ...INITIAL_SEARCH_FILTERS, updatedFrom: '2026-06-01' }),
    true,
  );
});

test('search constants expose all entity types, match categories, and page templates', () => {
  assert.equal(ENTITY_TYPE_LABELS.page, 'Page');
  assert.equal(ENTITY_TYPE_LABELS.notebook, 'Notebook');
  assert.equal(ENTITY_TYPE_LABELS.topic, 'Topic');
  assert.equal(MATCH_CATEGORY_LABELS.handwriting, 'Handwriting OCR');
  assert.ok(PAGE_TEMPLATE_FILTER_OPTIONS.some((o) => o.value === 'cornell_notes'));
});

test('search UI components never use dangerouslySetInnerHTML and support AbortController', () => {
  const highlightSrc = fs.readFileSync(
    path.join(__dirname, 'components/highlighted-text.tsx'),
    'utf8',
  );
  const dialogSrc = fs.readFileSync(
    path.join(__dirname, 'components/global-search-dialog.tsx'),
    'utf8',
  );

  assert.equal(highlightSrc.includes('dangerouslySetInnerHTML'), false);
  assert.equal(dialogSrc.includes('dangerouslySetInnerHTML'), false);
  assert.equal(dialogSrc.includes('AbortController'), true);
  assert.equal(dialogSrc.includes('ArrowDown'), true);
  assert.equal(dialogSrc.includes('Escape'), true);
});
