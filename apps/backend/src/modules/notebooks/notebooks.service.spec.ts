import { HttpStatus } from '@nestjs/common';
import { type ClientSession, type Connection, type Model, Types } from 'mongoose';

import type { MediaStorage } from '../../integrations/cloudinary/cloudinary.service';
import type { PagesService } from '../pages/pages.service';
import type { Topic } from '../topics/schemas/topic.schema';
import { NotebooksService } from './notebooks.service';
import type { Notebook, NotebookDocument } from './schemas/notebook.schema';

const OWNER_A = new Types.ObjectId('676f1c2e9f8e4a0012345601');
const OWNER_B = new Types.ObjectId('676f1c2e9f8e4a0012345602');
const TOPIC_ACTIVE = new Types.ObjectId('676f1c2e9f8e4a0012345611');
const TOPIC_ARCHIVED = new Types.ObjectId('676f1c2e9f8e4a0012345612');
const NOTEBOOK_1 = new Types.ObjectId('676f1c2e9f8e4a0012345621');
const NOTEBOOK_2 = new Types.ObjectId('676f1c2e9f8e4a0012345622');

const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00]);

function makeNotebookDoc(overrides: Partial<Record<string, unknown>> = {}): NotebookDocument {
  const now = new Date('2026-12-30T08:00:00.000Z');
  return {
    _id: NOTEBOOK_1,
    ownerId: OWNER_A,
    topicId: null,
    title: 'Operating Systems',
    description: 'Processes, memory, and scheduling',
    subtitle: 'Semester 5',
    coverType: 'gradient',
    coverColor: 'sage',
    coverGradient: 'forest',
    coverPattern: 'dots',
    coverIcon: 'book',
    coverImageUrl: null,
    coverImagePublicId: null,
    isFavorite: false,
    sortOrder: 0,
    lastOpenedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as unknown as NotebookDocument;
}

function makeFile(buffer: Buffer, mimetype = 'image/png', size?: number): Express.Multer.File {
  return {
    fieldname: 'cover',
    originalname: 'cover.png',
    encoding: '7bit',
    mimetype,
    buffer,
    size: size ?? buffer.length,
  } as Express.Multer.File;
}

function createHarness(doc = makeNotebookDoc()) {
  const mockSession = {
    withTransaction: jest.fn(async (fn: () => Promise<void>) => {
      await fn();
    }),
    endSession: jest.fn().mockResolvedValue(undefined),
  };

  const connection = {
    startSession: jest.fn().mockResolvedValue(mockSession),
  } as unknown as Connection;

  const pagesService = {
    createInitialPageInSession: jest.fn().mockResolvedValue(undefined),
    deleteByNotebookInSession: jest.fn().mockResolvedValue(undefined),
    deleteByNotebooksInSession: jest.fn().mockResolvedValue(undefined),
  } as unknown as PagesService;

  const notebookModel = {
    create: jest.fn().mockImplementation(async (payload: unknown) => {
      if (Array.isArray(payload)) return [doc];
      return doc;
    }),
    findOne: jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ sortOrder: 1 }) }),
        }),
      }),
      select: jest.fn().mockReturnValue({
        session: jest.fn().mockReturnThis(),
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
          session: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue([
              { _id: NOTEBOOK_1, coverImagePublicId: 'souvenir/notebook-covers/old-1' },
              { _id: NOTEBOOK_2, coverImagePublicId: null },
            ]),
          }),
          exec: jest.fn().mockResolvedValue([{ _id: NOTEBOOK_1 }, { _id: NOTEBOOK_2 }]),
        }),
      }),
    }),
    countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(2) }),
    findOneAndUpdate: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(doc) }),
    findOneAndDelete: jest.fn().mockReturnValue({
      session: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(doc) }),
      exec: jest.fn().mockResolvedValue(doc),
    }),
    deleteMany: jest.fn().mockReturnValue({
      session: jest
        .fn()
        .mockReturnValue({ exec: jest.fn().mockResolvedValue({ deletedCount: 2 }) }),
      exec: jest.fn().mockResolvedValue({ deletedCount: 2 }),
    }),
    bulkWrite: jest.fn().mockResolvedValue({ modifiedCount: 2 }),
  } as unknown as Model<Notebook>;

  const topicModel = {
    findOne: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({ _id: TOPIC_ACTIVE, isArchived: false }),
        }),
      }),
    }),
    find: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue([]),
        }),
      }),
    }),
  } as unknown as Model<Topic>;

  const mediaStorage = {
    uploadAvatar: jest.fn(),
    uploadCover: jest.fn().mockResolvedValue({
      publicId: 'souvenir/notebook-covers/new-cover',
      secureUrl: 'https://res.cloudinary.com/demo/image/upload/new-cover.webp',
    }),
    deleteAsset: jest.fn().mockResolvedValue(undefined),
  } as unknown as MediaStorage;

  const service = new NotebooksService(
    notebookModel,
    topicModel,
    mediaStorage,
    connection,
    pagesService,
  );
  return {
    service,
    notebookModel,
    topicModel,
    mediaStorage,
    connection,
    mockSession,
    pagesService,
    doc,
  };
}

describe('NotebooksService', () => {
  it('creates an independent notebook with incremented sortOrder and strips image type without upload', async () => {
    const h = createHarness();
    const res = await h.service.create(OWNER_A.toString(), {
      title: '  Field Notes  ',
      description: 'Standalone thoughts',
      subtitle: '2026',
      coverType: 'image',
      coverGradient: 'dusk',
    });

    expect(h.notebookModel.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          ownerId: OWNER_A,
          topicId: null,
          title: 'Field Notes',
          description: 'Standalone thoughts',
          subtitle: '2026',
          coverType: 'gradient',
          coverGradient: 'dusk',
          coverImageUrl: null,
          coverImagePublicId: null,
          sortOrder: 2,
        }),
      ],
      { session: h.mockSession },
    );
    expect(h.pagesService.createInitialPageInSession).toHaveBeenCalledWith(
      OWNER_A,
      NOTEBOOK_1,
      h.mockSession,
    );
    expect(res.id).toBe(NOTEBOOK_1.toString());
    expect(res.topicId).toBeNull();
  });

  it('creates a notebook with custom cover atomically and cleans up Cloudinary asset if DB create fails', async () => {
    const h = createHarness(
      makeNotebookDoc({
        coverType: 'image',
        coverImageUrl: 'https://res.cloudinary.com/demo/image/upload/new-cover.webp',
        coverImagePublicId: 'souvenir/notebook-covers/new-cover',
      }),
    );

    // Rejects spoofed file before calling Cloudinary or DB
    await expect(
      h.service.createWithCover(
        OWNER_A.toString(),
        { title: 'Bad Cover NB' },
        makeFile(Buffer.from('not-an-image'), 'image/png'),
      ),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
    expect(h.mediaStorage.uploadCover).not.toHaveBeenCalled();

    // Success path uploads once and persists coverType: image with secureUrl
    const created = await h.service.createWithCover(
      OWNER_A.toString(),
      { title: '  Custom Cover NB  ', subtitle: 'With upload' },
      makeFile(VALID_PNG),
    );
    expect(h.mediaStorage.uploadCover).toHaveBeenCalledTimes(1);
    expect(h.notebookModel.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          ownerId: OWNER_A,
          title: 'Custom Cover NB',
          subtitle: 'With upload',
          coverType: 'image',
          coverImageUrl: 'https://res.cloudinary.com/demo/image/upload/new-cover.webp',
          coverImagePublicId: 'souvenir/notebook-covers/new-cover',
        }),
      ],
      { session: h.mockSession },
    );
    expect(h.pagesService.createInitialPageInSession).toHaveBeenCalledWith(
      OWNER_A,
      NOTEBOOK_1,
      h.mockSession,
    );
    expect(created.coverType).toBe('image');

    // DB failure cleans up uploaded Cloudinary asset
    (h.notebookModel.create as jest.Mock).mockRejectedValueOnce(new Error('DB write failed'));
    (h.mediaStorage.deleteAsset as jest.Mock).mockClear();
    await expect(
      h.service.createWithCover(OWNER_A.toString(), { title: 'Rollback NB' }, makeFile(VALID_PNG)),
    ).rejects.toThrow('DB write failed');
    expect(h.mediaStorage.deleteAsset).toHaveBeenCalledWith('souvenir/notebook-covers/new-cover');
  });

  it('creates a topic-linked notebook after verifying active ownership', async () => {
    const h = createHarness(makeNotebookDoc({ topicId: TOPIC_ACTIVE }));
    (h.topicModel.find as jest.Mock).mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest
            .fn()
            .mockResolvedValue([{ _id: TOPIC_ACTIVE, title: 'CS Core', isArchived: false }]),
        }),
      }),
    });

    const res = await h.service.create(OWNER_A.toString(), {
      title: 'Compilers',
      topicId: TOPIC_ACTIVE.toString(),
    });

    expect(h.topicModel.findOne).toHaveBeenCalledWith({ _id: TOPIC_ACTIVE, ownerId: OWNER_A });
    expect(res.topicId).toBe(TOPIC_ACTIVE.toString());
    expect(res.topicTitle).toBe('CS Core');
    expect(res.topicIsArchived).toBe(false);
  });

  it('rejects linking a notebook to another user topic (404) or an archived topic (400)', async () => {
    const h = createHarness();
    (h.topicModel.findOne as jest.Mock).mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
      }),
    });

    await expect(
      h.service.create(OWNER_B.toString(), {
        title: 'Stolen topic',
        topicId: TOPIC_ACTIVE.toString(),
      }),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });

    (h.topicModel.findOne as jest.Mock).mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({ _id: TOPIC_ARCHIVED, isArchived: true }),
        }),
      }),
    });

    await expect(
      h.service.create(OWNER_A.toString(), {
        title: 'Archived topic nb',
        topicId: TOPIC_ARCHIVED.toString(),
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
  });

  it('hides notebooks in archived topics by default and shows them when includeArchivedTopics=true', async () => {
    const h = createHarness();
    (h.topicModel.find as jest.Mock).mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue([{ _id: TOPIC_ARCHIVED }]),
        }),
      }),
    });

    await h.service.list(OWNER_A.toString(), {
      search: 'sys (os)',
      isFavorite: true,
      sort: 'opened_desc',
      page: 1,
      limit: 12,
    });

    expect(h.notebookModel.find).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId: OWNER_A,
        isFavorite: true,
        topicId: { $nin: [TOPIC_ARCHIVED] },
      }),
    );

    (h.notebookModel.find as jest.Mock).mockClear();
    await h.service.list(OWNER_A.toString(), {
      includeArchivedTopics: true,
      page: 1,
      limit: 12,
    });
    expect(h.notebookModel.find).toHaveBeenCalledWith({ ownerId: OWNER_A });
  });

  it('filters independent notebooks and returns summary metrics excluding archived topics', async () => {
    const h = createHarness();
    await h.service.list(OWNER_A.toString(), { independent: true });
    expect(h.notebookModel.find).toHaveBeenCalledWith({ ownerId: OWNER_A, topicId: null });

    (h.topicModel.find as jest.Mock).mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue([{ _id: TOPIC_ARCHIVED }]),
        }),
      }),
    });
    (h.notebookModel.countDocuments as jest.Mock)
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(4) })
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(2) })
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(1) });

    const summary = await h.service.getSummary(OWNER_A.toString());
    expect(summary.totalNotebooks).toBe(4);
    expect(summary.independentCount).toBe(2);
    expect(summary.favoriteCount).toBe(1);
    expect(summary.recentlyOpened).toHaveLength(1);
  });

  it('touches lastOpenedAt on findById and rejects unowned or malformed IDs', async () => {
    const h = createHarness();
    await h.service.findById(OWNER_A.toString(), NOTEBOOK_1.toString());
    expect(h.notebookModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: NOTEBOOK_1, ownerId: OWNER_A },
      { $set: { lastOpenedAt: expect.any(Date) } },
      { new: true },
    );

    (h.notebookModel.findOneAndUpdate as jest.Mock).mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(null),
    });
    await expect(
      h.service.findById(OWNER_B.toString(), NOTEBOOK_1.toString()),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });

    await expect(h.service.findById(OWNER_A.toString(), 'invalid-id')).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
    });
  });

  it('updates metadata, preserves unchanged archived topicId, rejects image cover without upload, and toggles favorites', async () => {
    const h = createHarness();
    await expect(
      h.service.update(OWNER_A.toString(), NOTEBOOK_1.toString(), { coverType: 'image' }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    await h.service.update(OWNER_A.toString(), NOTEBOOK_1.toString(), {
      title: '  OS Deep Dive  ',
      topicId: TOPIC_ACTIVE.toString(),
    });
    expect(h.notebookModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: NOTEBOOK_1, ownerId: OWNER_A },
      { $set: { title: 'OS Deep Dive', topicId: TOPIC_ACTIVE } },
      { new: true, runValidators: true },
    );

    // Preserves an existing archived topicId when metadata changes without switching topics
    const hArch = createHarness(makeNotebookDoc({ topicId: TOPIC_ARCHIVED }));
    await hArch.service.update(OWNER_A.toString(), NOTEBOOK_1.toString(), {
      title: 'Renamed Under Archived Topic',
      topicId: TOPIC_ARCHIVED.toString(),
    });
    expect(hArch.topicModel.findOne).not.toHaveBeenCalled();
    expect(hArch.notebookModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: NOTEBOOK_1, ownerId: OWNER_A },
      { $set: { title: 'Renamed Under Archived Topic' } },
      { new: true, runValidators: true },
    );

    await h.service.setFavorite(OWNER_A.toString(), NOTEBOOK_1.toString(), true);
    expect(h.notebookModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: NOTEBOOK_1, ownerId: OWNER_A },
      { $set: { isFavorite: true } },
      { new: true },
    );
  });

  it('validates cover magic bytes, replaces old Cloudinary asset only after DB save, and deletes safely', async () => {
    const h = createHarness(
      makeNotebookDoc({
        coverType: 'image',
        coverImageUrl: 'https://res.cloudinary.com/demo/old.webp',
        coverImagePublicId: 'souvenir/notebook-covers/old-cover',
      }),
    );

    // Spoofed PNG bytes rejected before touching storage or DB
    await expect(
      h.service.uploadCover(
        OWNER_A.toString(),
        NOTEBOOK_1.toString(),
        makeFile(Buffer.from('not-an-image'), 'image/png'),
      ),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
    expect(h.mediaStorage.uploadCover).not.toHaveBeenCalled();

    // Valid upload replaces and deletes previous asset after save
    await h.service.uploadCover(OWNER_A.toString(), NOTEBOOK_1.toString(), makeFile(VALID_PNG));
    expect(h.mediaStorage.uploadCover).toHaveBeenCalledTimes(1);
    expect(h.mediaStorage.deleteAsset).toHaveBeenCalledWith('souvenir/notebook-covers/old-cover');

    // Failed upload leaves existing cover intact (no DB update, no delete of old asset)
    (h.mediaStorage.uploadCover as jest.Mock).mockRejectedValueOnce(new Error('network error'));
    (h.mediaStorage.deleteAsset as jest.Mock).mockClear();
    (h.notebookModel.findOneAndUpdate as jest.Mock).mockClear();
    await expect(
      h.service.uploadCover(OWNER_A.toString(), NOTEBOOK_1.toString(), makeFile(VALID_PNG)),
    ).rejects.toThrow('network error');
    expect(h.notebookModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(h.mediaStorage.deleteAsset).not.toHaveBeenCalled();

    // Deleting cover resets coverType back to gradient and deletes asset
    await h.service.deleteCover(OWNER_A.toString(), NOTEBOOK_1.toString());
    expect(h.notebookModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: NOTEBOOK_1, ownerId: OWNER_A },
      {
        $set: {
          coverType: 'gradient',
          coverImageUrl: null,
          coverImagePublicId: null,
          coverAssetId: null,
        },
      },
      { new: true },
    );
    expect(h.mediaStorage.deleteAsset).toHaveBeenCalledWith('souvenir/notebook-covers/old-cover');
  });

  it('removes notebook and cleans up its Cloudinary cover asset', async () => {
    const h = createHarness(
      makeNotebookDoc({ coverImagePublicId: 'souvenir/notebook-covers/to-delete' }),
    );
    const res = await h.service.remove(OWNER_A.toString(), NOTEBOOK_1.toString());

    expect(res.deletedId).toBe(NOTEBOOK_1.toString());
    expect(h.pagesService.deleteByNotebookInSession).toHaveBeenCalledWith(
      OWNER_A,
      NOTEBOOK_1,
      h.mockSession,
    );
    expect(h.mediaStorage.deleteAsset).toHaveBeenCalledWith('souvenir/notebook-covers/to-delete');
  });

  it('deletes only owner+topic notebooks inside a session and returns non-empty cover public IDs', async () => {
    const h = createHarness();
    const session = {} as ClientSession;
    const queryObj = {
      session: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([
        { _id: NOTEBOOK_1, coverImagePublicId: 'souvenir/notebook-covers/old-1' },
        { _id: NOTEBOOK_2, coverImagePublicId: null },
      ]),
    };
    (h.notebookModel.find as jest.Mock).mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue(queryObj),
      }),
    });

    const publicIds = await h.service.deleteByTopicInSession(OWNER_A, TOPIC_ACTIVE, session);
    expect(h.notebookModel.find).toHaveBeenCalledWith({ ownerId: OWNER_A, topicId: TOPIC_ACTIVE });
    expect(queryObj.session).toHaveBeenCalledWith(session);
    expect(h.pagesService.deleteByNotebooksInSession).toHaveBeenCalledWith(
      OWNER_A,
      [NOTEBOOK_1, NOTEBOOK_2],
      session,
    );
    expect(h.notebookModel.deleteMany).toHaveBeenCalledWith({
      ownerId: OWNER_A,
      topicId: TOPIC_ACTIVE,
    });
    expect(publicIds).toEqual(['souvenir/notebook-covers/old-1']);
  });

  it('rejects duplicate IDs and unowned notebooks on reorder, then bulk writes valid orders', async () => {
    const h = createHarness();

    await expect(
      h.service.reorder(OWNER_A.toString(), {
        notebookIds: [NOTEBOOK_1.toString(), NOTEBOOK_1.toString()],
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    const ok = await h.service.reorder(OWNER_A.toString(), {
      notebookIds: [NOTEBOOK_2.toString(), NOTEBOOK_1.toString()],
    });
    expect(ok.updatedCount).toBe(2);
    expect(h.notebookModel.bulkWrite).toHaveBeenCalledTimes(1);

    (h.notebookModel.find as jest.Mock).mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue([{ _id: NOTEBOOK_1 }]),
        }),
      }),
    });
    await expect(
      h.service.reorder(OWNER_A.toString(), {
        notebookIds: [NOTEBOOK_1.toString(), NOTEBOOK_2.toString()],
      }),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
  });
});
