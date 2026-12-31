import { HttpStatus } from '@nestjs/common';
import { type Connection, type Model, Types } from 'mongoose';

import type { NotebooksService } from '../notebooks/notebooks.service';
import type { Topic, TopicDocument } from './schemas/topic.schema';
import { normalizeTopicTags, TopicsService } from './topics.service';

const OWNER_A = new Types.ObjectId('676f1c2e9f8e4a0012345601');
const OWNER_B = new Types.ObjectId('676f1c2e9f8e4a0012345602');
const TOPIC_1 = new Types.ObjectId('676f1c2e9f8e4a0012345611');
const TOPIC_2 = new Types.ObjectId('676f1c2e9f8e4a0012345612');

function makeTopicDoc(overrides: Partial<Record<string, unknown>> = {}): TopicDocument {
  const now = new Date('2026-12-30T06:00:00.000Z');
  return {
    _id: TOPIC_1,
    ownerId: OWNER_A,
    title: 'System Design',
    description: 'Distributed systems fundamentals',
    status: 'not_started',
    startDate: new Date('2026-12-01T00:00:00.000Z'),
    targetDate: null,
    completedAt: null,
    tags: ['architecture'],
    icon: 'code',
    color: 'sage',
    isArchived: false,
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as unknown as TopicDocument;
}

function makeQueryWithSession<T>(value: T) {
  return {
    session: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(value),
    }),
    exec: jest.fn().mockResolvedValue(value),
  };
}

function createHarness(doc = makeTopicDoc()) {
  const mockSession = {
    withTransaction: jest.fn(async (fn: () => Promise<void>) => {
      await fn();
    }),
    endSession: jest.fn().mockResolvedValue(undefined),
  };

  const connection = {
    startSession: jest.fn().mockResolvedValue(mockSession),
  } as unknown as Connection;

  const notebooksService = {
    deleteByTopicInSession: jest.fn().mockResolvedValue([]),
    cleanupAssets: jest.fn().mockResolvedValue(undefined),
  } as unknown as NotebooksService;

  const topicModel = {
    create: jest.fn().mockResolvedValue(doc),
    findOne: jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ sortOrder: 2 }) }),
        }),
      }),
      session: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      }),
      exec: jest.fn().mockResolvedValue(doc),
    }),
    find: jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnValue({
        skip: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([doc]) }),
        }),
        limit: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([doc]) }),
      }),
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue([{ _id: TOPIC_1 }, { _id: TOPIC_2 }]),
        }),
      }),
    }),
    countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(1) }),
    aggregate: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue([
        {
          activeCounts: [
            { _id: 'in_progress', count: 2 },
            { _id: 'completed', count: 1 },
          ],
          archivedCount: [{ count: 1 }],
        },
      ]),
    }),
    findOneAndUpdate: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(doc) }),
    findOneAndDelete: jest.fn().mockReturnValue(makeQueryWithSession(doc)),
    bulkWrite: jest.fn().mockResolvedValue({ modifiedCount: 2 }),
  } as unknown as Model<Topic>;

  const service = new TopicsService(topicModel, connection, notebooksService);
  return { service, topicModel, connection, mockSession, notebooksService, doc };
}

describe('normalizeTopicTags', () => {
  it('lowercases, trims, and deduplicates tags', () => {
    expect(normalizeTopicTags(['  Math ', 'math', 'CS', ''])).toEqual(['math', 'cs']);
  });

  it('rejects overly long tags', () => {
    expect(() => normalizeTopicTags(['x'.repeat(33)])).toThrow(/at most 32/i);
  });
});

describe('TopicsService', () => {
  it('creates a topic with next sortOrder and sets completedAt when created as completed', async () => {
    const h = createHarness(makeTopicDoc({ status: 'completed', completedAt: new Date() }));
    await h.service.create(OWNER_A.toString(), {
      title: '  Algorithms  ',
      description: 'Graphs and DP',
      status: 'completed',
      startDate: '2026-12-01',
      targetDate: '2026-12-31',
      tags: ['CS', 'Algorithms'],
      icon: 'code',
      color: 'indigo',
    });

    expect(h.topicModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId: OWNER_A,
        title: 'Algorithms',
        sortOrder: 3,
        tags: ['cs', 'algorithms'],
        completedAt: expect.any(Date),
        isArchived: false,
      }),
    );
  });

  it('rejects empty title and targetDate earlier than startDate', async () => {
    const h = createHarness();

    await expect(h.service.create(OWNER_A.toString(), { title: '   ' })).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
    });

    await expect(
      h.service.create(OWNER_A.toString(), {
        title: 'Bad dates',
        startDate: '2026-12-20',
        targetDate: '2026-12-10',
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
  });

  it('lists topics scoped strictly to ownerId with pagination and search', async () => {
    const h = createHarness();
    const res = await h.service.list(OWNER_A.toString(), {
      status: 'in_progress',
      isArchived: false,
      search: 'system (design)',
      tags: 'architecture,backend',
      sort: 'title_asc',
      page: 1,
      limit: 12,
    });

    expect(h.topicModel.find).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId: OWNER_A,
        isArchived: false,
        status: 'in_progress',
        tags: { $all: ['architecture', 'backend'] },
      }),
    );
    expect(res.meta.totalItems).toBe(1);
    expect(res.meta.totalPages).toBe(1);
  });

  it('returns topic summary counts from aggregation', async () => {
    const h = createHarness();
    const summary = await h.service.getSummary(OWNER_A.toString());

    expect(summary.totalActive).toBe(3);
    expect(summary.notStarted).toBe(0);
    expect(summary.inProgress).toBe(2);
    expect(summary.completed).toBe(1);
    expect(summary.archived).toBe(1);
    expect(summary.recentlyUpdated).toHaveLength(1);
  });

  it('sets completedAt when transitioning to completed and clears when reopened', async () => {
    const h = createHarness(makeTopicDoc({ status: 'in_progress', completedAt: null }));
    await h.service.update(OWNER_A.toString(), TOPIC_1.toString(), { status: 'completed' });
    expect(h.topicModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: TOPIC_1, ownerId: OWNER_A },
      { $set: expect.objectContaining({ status: 'completed', completedAt: expect.any(Date) }) },
      { new: true, runValidators: true },
    );

    const h2 = createHarness(makeTopicDoc({ status: 'completed', completedAt: new Date() }));
    await h2.service.update(OWNER_A.toString(), TOPIC_1.toString(), { status: 'in_progress' });
    expect(h2.topicModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: TOPIC_1, ownerId: OWNER_A },
      { $set: expect.objectContaining({ status: 'in_progress', completedAt: null }) },
      { new: true, runValidators: true },
    );
  });

  it('rejects cross-user access and invalid ObjectIds safely', async () => {
    const h = createHarness();
    (h.topicModel.findOne as jest.Mock).mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(null),
    });

    await expect(h.service.findById(OWNER_B.toString(), TOPIC_1.toString())).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
    });

    await expect(h.service.findById(OWNER_A.toString(), 'not-an-object-id')).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
    });
  });

  it('archives, restores, and cascades permanent deletion transactionally with post-commit asset cleanup', async () => {
    const h = createHarness();
    (h.notebooksService.deleteByTopicInSession as jest.Mock).mockResolvedValueOnce([
      'souvenir/notebook-covers/a',
      'souvenir/notebook-covers/b',
    ]);

    await h.service.archive(OWNER_A.toString(), TOPIC_1.toString());
    expect(h.topicModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: TOPIC_1, ownerId: OWNER_A },
      { $set: { isArchived: true } },
      { new: true },
    );

    await h.service.restore(OWNER_A.toString(), TOPIC_1.toString());
    expect(h.topicModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: TOPIC_1, ownerId: OWNER_A },
      { $set: { isArchived: false } },
      { new: true },
    );

    const delRes = await h.service.remove(OWNER_A.toString(), TOPIC_1.toString());
    expect(delRes.deletedId).toBe(TOPIC_1.toString());
    expect(h.mockSession.withTransaction).toHaveBeenCalledTimes(1);
    expect(h.notebooksService.deleteByTopicInSession).toHaveBeenCalledWith(
      OWNER_A,
      TOPIC_1,
      h.mockSession,
    );
    expect(h.topicModel.findOneAndDelete).toHaveBeenCalledWith({ _id: TOPIC_1, ownerId: OWNER_A });
    expect(h.notebooksService.cleanupAssets).toHaveBeenCalledWith([
      'souvenir/notebook-covers/a',
      'souvenir/notebook-covers/b',
    ]);
    expect(h.mockSession.endSession).toHaveBeenCalledTimes(1);
  });

  it('falls back safely when MongoDB does not support transactions (error code 20)', async () => {
    const h = createHarness();
    (h.mockSession.withTransaction as jest.Mock).mockRejectedValueOnce({
      code: 20,
      message: 'Transaction numbers are only allowed on a replica set member or mongos',
    });
    (h.notebooksService.deleteByTopicInSession as jest.Mock).mockResolvedValueOnce([
      'souvenir/notebook-covers/fallback',
    ]);

    const res = await h.service.remove(OWNER_A.toString(), TOPIC_1.toString());
    expect(res.deletedId).toBe(TOPIC_1.toString());
    expect(h.notebooksService.deleteByTopicInSession).toHaveBeenCalledWith(OWNER_A, TOPIC_1);
    expect(h.notebooksService.cleanupAssets).toHaveBeenCalledWith([
      'souvenir/notebook-covers/fallback',
    ]);
    expect(h.mockSession.endSession).toHaveBeenCalledTimes(1);
  });

  it('throws 404 on topic delete without touching notebooks or assets when topic is unowned/missing', async () => {
    const h = createHarness();
    (h.topicModel.findOne as jest.Mock).mockReturnValueOnce(makeQueryWithSession(null));

    await expect(h.service.remove(OWNER_B.toString(), TOPIC_1.toString())).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
    });
    expect(h.notebooksService.deleteByTopicInSession).not.toHaveBeenCalled();
    expect(h.notebooksService.cleanupAssets).not.toHaveBeenCalled();
    expect(h.mockSession.endSession).toHaveBeenCalledTimes(1);
  });

  it('rejects duplicate IDs and unowned topics on reorder, then bulk writes valid orders', async () => {
    const h = createHarness();

    await expect(
      h.service.reorder(OWNER_A.toString(), { topicIds: [TOPIC_1.toString(), TOPIC_1.toString()] }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    const ok = await h.service.reorder(OWNER_A.toString(), {
      topicIds: [TOPIC_2.toString(), TOPIC_1.toString()],
    });
    expect(ok.updatedCount).toBe(2);
    expect(h.topicModel.bulkWrite).toHaveBeenCalledTimes(1);

    (h.topicModel.find as jest.Mock).mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue([{ _id: TOPIC_1 }]), // missing TOPIC_2 -> unowned!
        }),
      }),
    });
    await expect(
      h.service.reorder(OWNER_A.toString(), { topicIds: [TOPIC_1.toString(), TOPIC_2.toString()] }),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
  });
});
