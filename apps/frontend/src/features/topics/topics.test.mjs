import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildTopicsQueryString, normalizeTagInput, toDateInputValue } from './constants.ts';
import { topicFormSchema } from './schemas.ts';

test('topicFormSchema validates required fields, lengths, dates, and tags', () => {
  const valid = {
    title: 'System Design',
    description: 'Distributed systems notes',
    status: 'in_progress',
    startDate: '2026-12-01',
    targetDate: '2027-01-15',
    tags: ['architecture', 'backend'],
    icon: 'code',
    color: 'indigo',
  };

  assert.equal(topicFormSchema.safeParse(valid).success, true);
  assert.equal(topicFormSchema.safeParse({ ...valid, title: '   ' }).success, false);
  assert.equal(topicFormSchema.safeParse({ ...valid, title: 'x'.repeat(121) }).success, false);
  assert.equal(
    topicFormSchema.safeParse({ ...valid, description: 'x'.repeat(1001) }).success,
    false,
  );
  assert.equal(
    topicFormSchema.safeParse({ ...valid, startDate: '2027-02-01', targetDate: '2027-01-01' })
      .success,
    false,
  );
  assert.equal(
    topicFormSchema.safeParse({
      ...valid,
      tags: Array.from({ length: 13 }, (_, i) => `t${i}`),
    }).success,
    false,
  );
});

test('topic helper utilities format query strings, tags, and dates deterministically', () => {
  assert.equal(normalizeTagInput('  Backend  '), 'backend');
  assert.equal(normalizeTagInput('x'.repeat(50)).length, 32);
  assert.equal(toDateInputValue('2026-12-30T10:20:30.000Z'), '2026-12-30');
  assert.equal(toDateInputValue(null), '');

  const qs = buildTopicsQueryString({
    isArchived: false,
    status: 'completed',
    search: 'design',
    sort: 'title_asc',
    page: 2,
    limit: 12,
  });
  assert.equal(
    qs,
    '?isArchived=false&status=completed&search=design&sort=title_asc&page=2&limit=12',
  );
  assert.equal(buildTopicsQueryString({ status: 'all' }), '');
});
