import { Types } from 'mongoose';

import { AnalyticsService } from './analytics.service';

describe('AnalyticsService', () => {
  const ownerId = new Types.ObjectId().toString();

  function execVal(val: unknown) {
    return { exec: jest.fn().mockResolvedValue(val) };
  }

  it('returns real owner-scoped aggregates and daily trend buckets', async () => {
    const topicModel = {
      aggregate: jest
        .fn()
        .mockReturnValueOnce(
          execVal([
            { _id: { status: 'completed', isArchived: false }, count: 2 },
            { _id: { status: 'in_progress', isArchived: false }, count: 1 },
            { _id: { status: 'not_started', isArchived: true }, count: 1 },
          ]),
        )
        .mockReturnValueOnce(execVal([])),
    };
    const notebookModel = {
      aggregate: jest
        .fn()
        .mockReturnValueOnce(execVal([{ _id: null, total: 5, favorites: 2, independent: 1 }]))
        .mockReturnValueOnce(execVal([])),
    };
    const pageModel = {
      countDocuments: jest.fn().mockReturnValue(execVal(12)),
      aggregate: jest
        .fn()
        .mockReturnValueOnce(execVal([{ _id: 'blank', count: 8 }]))
        .mockReturnValueOnce(execVal([])),
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        lean: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue([
          {
            _id: new Types.ObjectId(),
            notebookId: new Types.ObjectId(),
            title: 'Page 1',
            pageNumber: 1,
            updatedAt: new Date(),
          },
        ]),
      }),
    };
    const versionModel = { countDocuments: jest.fn().mockReturnValue(execVal(9)) };
    const assetModel = {
      aggregate: jest.fn().mockReturnValue(execVal([{ _id: null, count: 3, bytes: 20480 }])),
    };
    const aiMessageModel = {
      aggregate: jest
        .fn()
        .mockReturnValueOnce(execVal([{ _id: null, count: 6, tokens: 1200 }]))
        .mockReturnValueOnce(execVal([])),
    };

    const service = new AnalyticsService(
      topicModel as never,
      notebookModel as never,
      pageModel as never,
      versionModel as never,
      assetModel as never,
      aiMessageModel as never,
    );

    const res = await service.getSummary(ownerId, { range: '7d', tz: 'Invalid/Zone' });
    expect(res.range.timezone).toBe('UTC');
    expect(res.activityTrend).toHaveLength(7);
    expect(res.overview.totalTopics).toBe(4);
    expect(res.overview.activeTopics).toBe(3);
    expect(res.overview.archivedTopics).toBe(1);
    expect(res.overview.completedTopics).toBe(2);
    expect(res.overview.totalNotebooks).toBe(5);
    expect(res.overview.favoriteNotebooks).toBe(2);
    expect(res.overview.totalPages).toBe(12);
    expect(res.overview.totalVersions).toBe(9);
    expect(res.overview.totalAssets).toBe(3);
    expect(res.overview.totalAssetBytes).toBe(20480);
    expect(res.overview.totalAiMessages).toBe(6);
    expect(res.overview.totalAiTokens).toBe(1200);
    expect(res.recentPages).toHaveLength(1);
  });

  it('returns clean zero values for empty datasets', async () => {
    const emptyAgg = { aggregate: jest.fn().mockReturnValue(execVal([])) };
    const emptyPages = {
      countDocuments: jest.fn().mockReturnValue(execVal(0)),
      aggregate: jest.fn().mockReturnValue(execVal([])),
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        lean: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue([]),
      }),
    };
    const service = new AnalyticsService(
      emptyAgg as never,
      emptyAgg as never,
      emptyPages as never,
      { countDocuments: jest.fn().mockReturnValue(execVal(0)) } as never,
      emptyAgg as never,
      emptyAgg as never,
    );

    const res = await service.getSummary(ownerId, { range: '30d', tz: 'UTC' });
    expect(res.activityTrend).toHaveLength(30);
    expect(res.overview.totalTopics).toBe(0);
    expect(res.overview.totalNotebooks).toBe(0);
    expect(res.overview.totalPages).toBe(0);
    expect(res.overview.totalAiMessages).toBe(0);
    expect(res.recentPages).toEqual([]);
  });
});
