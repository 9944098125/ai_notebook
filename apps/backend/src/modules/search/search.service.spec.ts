import { Types } from 'mongoose';

import { AppException } from '../../common/exceptions/error-codes';
import { SearchIndexingService } from './search-indexing.service';
import { SearchService } from './search.service';
import {
  buildHighlightSegments,
  buildSafeSnippet,
  extractSearchableFieldsFromDocument,
  sanitizeSearchQuery,
} from './utils/search-text.util';

describe('Search text utilities', () => {
  it('extracts paragraphs, headings, tables, lists, checklists, media captions, and OCR text while ignoring base64', () => {
    const doc = {
      type: 'doc',
      version: 1,
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Biology Notes' }],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'Cellular respiration overview' }] },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableHeader',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Stage' }] }],
                },
                {
                  type: 'tableCell',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Glycolysis' }] }],
                },
              ],
            },
          ],
        },
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: true },
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'Review ATP yield' }] },
              ],
            },
          ],
        },
        {
          type: 'mediaEmbed',
          attrs: {
            src: 'data:image/png;base64,AAAA',
            alt: 'Mitochondria diagram',
            caption: 'Krebs cycle membrane',
            filename: 'mitochondria.png',
          },
        },
        {
          type: 'paragraph',
          attrs: { ocr: true },
          content: [{ type: 'text', text: 'Handwritten pyruvate note' }],
        },
      ],
    };

    const extracted = extractSearchableFieldsFromDocument(doc);
    expect(extracted.plainText).toContain('Biology Notes');
    expect(extracted.plainText).toContain('Cellular respiration overview');
    expect(extracted.plainText).not.toContain('data:image/png;base64');
    expect(extracted.tableText).toContain('Glycolysis');
    expect(extracted.listText).toContain('Review ATP yield');
    expect(extracted.inlineAssetKeywords).toContain('Mitochondria diagram');
    expect(extracted.inlineAssetKeywords).toContain('Krebs cycle membrane');
    expect(extracted.inlineAssetKeywords).toContain('mitochondria.png');
    expect(extracted.recognizedText).toContain('Handwritten pyruvate note');
  });

  it('builds safe highlight segments and bounded snippets without HTML', () => {
    const segments = buildHighlightSegments(
      'React hooks & <script>alert(1)</script> guide',
      'react',
    );
    expect(segments[0]).toEqual({ text: 'React', matched: true });
    expect(segments.some((s) => s.text.includes('<script>') && !s.matched)).toBe(true);

    const longText = `${'word '.repeat(30)}targetKeyword${' tail'.repeat(30)}`;
    const snippet = buildSafeSnippet(longText, 'targetKeyword', 80);
    expect(snippet.length).toBeLessThanOrEqual(84);
    expect(snippet).toContain('targetKeyword');
    expect(sanitizeSearchQuery('  hello\0   world  ')).toBe('hello world');
  });
});

describe('SearchService', () => {
  const ownerId = new Types.ObjectId().toString();
  const otherUserId = new Types.ObjectId().toString();
  const topicId = new Types.ObjectId();
  const notebookId = new Types.ObjectId();
  const pageId = new Types.ObjectId();

  function createMocks() {
    const execChain = (value: unknown) => ({
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(value),
    });

    const projectionModel = {
      find: jest.fn().mockReturnValue(execChain([])),
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(0) }),
    };

    const recentSearchModel = {
      find: jest.fn().mockReturnValue(execChain([])),
      findOneAndUpdate: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: new Types.ObjectId(),
          query: 'react hooks',
          lastSearchedAt: new Date('2026-06-21T10:00:00.000Z'),
        }),
      }),
      deleteMany: jest
        .fn()
        .mockReturnValue({ exec: jest.fn().mockResolvedValue({ deletedCount: 2 }) }),
    };

    const indexingService = {
      ensureOwnerHasProjections: jest.fn().mockResolvedValue(undefined),
    } as unknown as SearchIndexingService;

    const service = new SearchService(
      projectionModel as never,
      recentSearchModel as never,
      indexingService,
    );

    return { service, projectionModel, recentSearchModel, execChain };
  }

  it('enforces ownerId isolation, filters, pagination, and match classification', async () => {
    const { service, projectionModel, execChain } = createMocks();
    const now = new Date('2026-06-21T10:00:00.000Z');
    const mockDoc = {
      _id: new Types.ObjectId(),
      ownerId: new Types.ObjectId(ownerId),
      entityType: 'page',
      entityId: pageId,
      topicId,
      notebookId,
      pageId,
      pageNumber: 3,
      topicTitle: 'Computer Science',
      notebookTitle: 'Algorithms',
      pageTitle: 'Dynamic Programming',
      plainText: 'Memoization table notes',
      tableText: 'Memoization table',
      listText: '',
      recognizedText: '',
      assetKeywords: '',
      tags: ['cs', 'dp'],
      pageTemplate: 'study_notes',
      entityCreatedAt: now,
      entityUpdatedAt: now,
    };

    projectionModel.find.mockReturnValue(execChain([mockDoc]));
    projectionModel.countDocuments.mockReturnValue({ exec: jest.fn().mockResolvedValue(1) });

    const res = await service.search(ownerId, {
      q: 'Memoization',
      topicId: topicId.toString(),
      notebookId: notebookId.toString(),
      pageTemplate: 'study_notes',
      tags: ['CS'],
      page: 1,
      limit: 10,
    });

    expect(res.strategy).toBe('mongodb_text_index');
    expect(res.meta.totalItems).toBe(1);
    expect(res.items[0]?.matchCategory).toBe('table');
    expect(res.items[0]?.href).toBe(
      `/notebooks/${notebookId.toString()}?pageId=${pageId.toString()}&q=Memoization`,
    );

    const passedFilter = projectionModel.find.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(String(passedFilter.ownerId)).toBe(ownerId);
    expect(passedFilter.isArchived).toBe(false);
    expect(passedFilter.tags).toEqual({ $in: ['cs'] });
  });

  it('rejects inverted date ranges and invalid ObjectIds', async () => {
    const { service } = createMocks();
    await expect(
      service.search(ownerId, {
        createdFrom: '2026-06-22T00:00:00.000Z',
        createdTo: '2026-06-21T00:00:00.000Z',
      }),
    ).rejects.toBeInstanceOf(AppException);

    await expect(service.search(ownerId, { topicId: 'not-an-object-id' })).rejects.toBeInstanceOf(
      AppException,
    );
  });

  it('records, deduplicates, lists, and clears recent searches strictly per owner', async () => {
    const { service, recentSearchModel } = createMocks();

    const ignored = await service.recordRecentSearch(ownerId, 'a');
    expect(ignored).toBeNull();

    const recorded = await service.recordRecentSearch(ownerId, '  React   Hooks  ');
    expect(recorded?.query).toBe('react hooks');
    expect(recentSearchModel.findOneAndUpdate).toHaveBeenCalledTimes(1);

    const cleared = await service.clearRecentSearches(otherUserId);
    expect(cleared.deletedCount).toBe(2);
    const deleteFilter = recentSearchModel.deleteMany.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(String(deleteFilter.ownerId)).toBe(otherUserId);
  });

  it('returns bounded typeahead suggestions for empty and prefix queries', async () => {
    const { service, recentSearchModel, projectionModel, execChain } = createMocks();
    recentSearchModel.find.mockReturnValue(
      execChain([
        {
          _id: new Types.ObjectId(),
          query: 'react',
          lastSearchedAt: new Date('2026-06-21T10:00:00.000Z'),
        },
      ]),
    );
    projectionModel.find.mockReturnValue(
      execChain([
        {
          _id: new Types.ObjectId(),
          entityType: 'notebook',
          entityId: notebookId,
          topicTitle: 'Frontend',
          notebookTitle: 'React.js',
          pageTitle: '',
        },
      ]),
    );

    const suggestions = await service.getSuggestions(ownerId, { q: 're', limit: 5 });
    expect(suggestions.items.length).toBe(2);
    expect(suggestions.items[0]?.kind).toBe('recent');
    expect(suggestions.items[1]?.kind).toBe('notebook');
    expect(suggestions.items[1]?.href).toBe(`/notebooks/${notebookId.toString()}`);
  });
});

describe('SearchIndexingService', () => {
  it('handles projection sync errors gracefully without throwing', async () => {
    const failingModel = {
      findById: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockRejectedValue(new Error('MongoDB temporary failure')),
        }),
      }),
      updateOne: jest.fn(),
      deleteOne: jest.fn(),
      deleteMany: jest.fn(),
    };

    const indexing = new SearchIndexingService(
      failingModel as never,
      failingModel as never,
      failingModel as never,
      failingModel as never,
      failingModel as never,
      failingModel as never,
    );

    await expect(indexing.syncPage(new Types.ObjectId().toString())).resolves.toBeUndefined();
    await expect(indexing.syncNotebook(new Types.ObjectId().toString())).resolves.toBeUndefined();
    await expect(indexing.syncTopic(new Types.ObjectId().toString())).resolves.toBeUndefined();
  });
});
