import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildNotebooksQueryString } from './constants.ts';
import { hasValidImageMagicBytes, notebookFormSchema, validateCoverFile } from './schemas.ts';

test('notebookFormSchema validates required title, lengths, and cover enums', () => {
  const valid = {
    title: 'Operating Systems',
    subtitle: 'Semester 5',
    description: 'Threads, scheduling, and memory management',
    topicId: '676f1c2e9f8e4a0012345611',
    coverType: 'gradient',
    coverColor: 'sage',
    coverGradient: 'forest',
    coverPattern: 'dots',
    coverIcon: 'book',
  };

  assert.equal(notebookFormSchema.safeParse(valid).success, true);
  assert.equal(notebookFormSchema.safeParse({ ...valid, title: '   ' }).success, false);
  assert.equal(notebookFormSchema.safeParse({ ...valid, title: 'x'.repeat(121) }).success, false);
  assert.equal(
    notebookFormSchema.safeParse({ ...valid, subtitle: 'x'.repeat(161) }).success,
    false,
  );
  assert.equal(
    notebookFormSchema.safeParse({ ...valid, description: 'x'.repeat(1001) }).success,
    false,
  );
  assert.equal(notebookFormSchema.safeParse({ ...valid, coverType: 'video' }).success, false);
});

test('validateCoverFile enforces MIME type, non-empty size, and 5 MB limit', () => {
  assert.equal(validateCoverFile({ type: 'image/jpeg', size: 1024 }), null);
  assert.equal(validateCoverFile({ type: 'image/png', size: 2048 }), null);
  assert.equal(validateCoverFile({ type: 'image/webp', size: 4096 }), null);
  assert.match(
    validateCoverFile({ type: 'image/svg+xml', size: 1024 }) ?? '',
    /JPEG, PNG, and WebP/,
  );
  assert.match(validateCoverFile({ type: 'image/png', size: 0 }) ?? '', /empty/i);
  assert.match(validateCoverFile({ type: 'image/png', size: 5 * 1024 * 1024 + 1 }) ?? '', /5 MB/);
});

test('buildNotebooksQueryString formats supported filters deterministically', () => {
  assert.equal(buildNotebooksQueryString({}), '');
  assert.equal(
    buildNotebooksQueryString({
      topicId: 'abc123',
      isFavorite: true,
      includeArchivedTopics: true,
      search: '  kernel  ',
      sort: 'opened_desc',
      page: 2,
      limit: 12,
    }),
    '?topicId=abc123&isFavorite=true&includeArchivedTopics=true&search=kernel&sort=opened_desc&page=2&limit=12',
  );
  assert.equal(
    buildNotebooksQueryString({ independent: true, sort: 'title_asc' }),
    '?independent=true&sort=title_asc',
  );
});

test('hasValidImageMagicBytes validates binary signatures and blocks spoofed image files', () => {
  assert.equal(
    hasValidImageMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'),
    true,
  );
  assert.equal(
    hasValidImageMagicBytes(
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      'image/png',
    ),
    true,
  );
  assert.equal(
    hasValidImageMagicBytes(
      new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]),
      'image/webp',
    ),
    true,
  );
  // Spoofed plain text disguised as PNG
  assert.equal(
    hasValidImageMagicBytes(new TextEncoder().encode('not-a-real-png!'), 'image/png'),
    false,
  );
  assert.equal(hasValidImageMagicBytes(new Uint8Array([0x89, 0x50]), 'image/jpeg'), false);
});
