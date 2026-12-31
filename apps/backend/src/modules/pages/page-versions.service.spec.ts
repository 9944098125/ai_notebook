import { HttpStatus } from '@nestjs/common';
import { Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { MAX_AUTO_VERSIONS_PER_PAGE } from './page-versions.constants';
import { PageVersionsService } from './page-versions.service';
import { PagesService } from './pages.service';

const OWNER_A = new Types.ObjectId('65f000000000000000000001');
const OWNER_B = new Types.ObjectId('65f000000000000000000002');
const NOTEBOOK_1 = new Types.ObjectId('65f100000000000000000001');
const PAGE_1 = new Types.ObjectId('65f200000000000000000001');
const PAGE_2 = new Types.ObjectId('65f200000000000000000002');
const VERSION_1 = new Types.ObjectId('65f300000000000000000001');
const VERSION_2 = new Types.ObjectId('65f300000000000000000002');

function makeDoc(text: string) {
  return {
    type: 'doc',
    version: 1,
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function makePageRecord(overrides: Record<string, unknown> = {}) {
  return {
    _id: PAGE_1,
    ownerId: OWNER_A,
    notebookId: NOTEBOOK_1,
    title: 'Lecture Notes',
    pageNumber: 1,
    templateId: 'blank',
    documentVersion: 1,
    revision: 2,
    document: makeDoc('Current text'),
    width: 210,
    height: 297,
    unit: 'mm',
    orientation: 'portrait',
    backgroundType: 'plain',
    backgroundColor: '#fdfcf9',
    showPageNumber: true,
    createdAt: new Date('2026-12-30T10:00:00.000Z'),
    updatedAt: new Date('2026-12-30T10:05:00.000Z'),
    ...overrides,
  };
}

function makeVersionRecord(overrides: Record<string, unknown> = {}) {
  return {
    _id: VERSION_1,
    ownerId: OWNER_A,
    notebookId: NOTEBOOK_1,
    pageId: PAGE_1,
    sourceRevision: 1,
    snapshotType: 'automatic',
    reason: 'auto_edit',
    label: null,
    contentHash: 'hash-1',
    documentVersion: 1,
    document: makeDoc('Historical text'),
    settings: {
      title: 'Old Title',
      width: 210,
      height: 297,
      unit: 'mm',
      orientation: 'portrait',
      backgroundType: 'ruled',
      backgroundColor: '#fdfcf9',
      showPageNumber: true,
    },
    createdAt: new Date('2026-12-30T09:50:00.000Z'),
    updatedAt: new Date('2026-12-30T09:50:00.000Z'),
    ...overrides,
  };
}

function createQueryChain<T>(value: T) {
  const chain: Record<string, jest.Mock> = {
    select: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    session: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(value),
  };
  return chain;
}

function buildHarness() {
  const versionModel = {
    find: jest.fn(),
    findOne: jest.fn(),
    countDocuments: jest.fn(),
    create: jest.fn(),
    deleteOne: jest.fn().mockReturnValue(createQueryChain({ deletedCount: 1 })),
    deleteMany: jest.fn().mockReturnValue(createQueryChain({ deletedCount: 1 })),
  };
  const pageModel = {
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
    findOneAndDelete: jest.fn(),
    find: jest.fn(),
    deleteMany: jest.fn().mockReturnValue(createQueryChain({ deletedCount: 1 })),
    bulkWrite: jest.fn().mockResolvedValue({}),
  };
  const notebookModel = {
    exists: jest.fn(),
  };
  const session = {
    withTransaction: jest.fn(async (fn: () => Promise<void>) => fn()),
    endSession: jest.fn().mockResolvedValue(undefined),
  };
  const connection = {
    startSession: jest.fn().mockResolvedValue(session),
  };

  const service = new PageVersionsService(
    versionModel as never,
    pageModel as never,
    notebookModel as never,
    connection as never,
  );

  return { service, versionModel, pageModel, notebookModel, connection, session };
}

describe('PageVersionsService', () => {
  it('captures an automatic snapshot on first save and prevents identical duplicate snapshots', async () => {
    const h = buildHarness();
    const page = makePageRecord();

    // First snapshot: no previous snapshots exist
    h.versionModel.findOne.mockReturnValueOnce(createQueryChain(null));
    h.versionModel.create.mockResolvedValueOnce(makeVersionRecord());
    h.versionModel.find.mockReturnValueOnce(createQueryChain([]));

    const first = await h.service.captureAutomaticSnapshot(page as never, 'auto_edit');
    expect(first).toBeTruthy();
    expect(h.versionModel.create).toHaveBeenCalledTimes(1);

    // Second call with identical contentHash: skipped
    const createdPayload = h.versionModel.create.mock.calls[0]?.[0] as { contentHash: string };
    h.versionModel.findOne.mockReturnValueOnce(
      createQueryChain({ contentHash: createdPayload.contentHash, createdAt: new Date() }),
    );
    const duplicate = await h.service.captureAutomaticSnapshot(page as never, 'auto_edit');
    expect(duplicate).toBeNull();
    expect(h.versionModel.create).toHaveBeenCalledTimes(1);
  });

  it('throttles ordinary auto_edit snapshots within 5 minutes while always allowing pre_restore', async () => {
    const h = buildHarness();
    const page = makePageRecord({ document: makeDoc('Updated within 1 minute') });

    h.versionModel.findOne
      .mockReturnValueOnce(createQueryChain({ contentHash: 'different-hash' }))
      .mockReturnValueOnce(createQueryChain({ createdAt: new Date() }));

    const throttled = await h.service.captureAutomaticSnapshot(page as never, 'auto_edit');
    expect(throttled).toBeNull();

    // pre_restore bypasses the 5-minute throttle
    h.versionModel.findOne.mockReturnValueOnce(createQueryChain({ contentHash: 'different-hash' }));
    h.versionModel.create.mockResolvedValueOnce(makeVersionRecord({ reason: 'pre_restore' }));
    const preRestore = await h.service.captureAutomaticSnapshot(page as never, 'pre_restore', {
      skipPrune: true,
    });
    expect(preRestore).toBeTruthy();
  });

  it('creates named checkpoints, prevents duplicate submissions, and rejects empty labels', async () => {
    const h = buildHarness();
    const page = makePageRecord();
    h.notebookModel.exists.mockReturnValue(createQueryChain({ _id: NOTEBOOK_1 }));
    h.pageModel.findOne.mockReturnValue(createQueryChain(page));

    await expect(
      h.service.createCheckpoint(OWNER_A.toString(), NOTEBOOK_1.toString(), PAGE_1.toString(), {
        label: '   ',
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    // No duplicate -> creates new named checkpoint
    h.versionModel.findOne.mockReturnValueOnce(createQueryChain(null));
    h.versionModel.create.mockResolvedValueOnce(
      makeVersionRecord({
        _id: VERSION_2,
        snapshotType: 'named',
        reason: 'checkpoint',
        label: 'Milestone 1',
        sourceRevision: 2,
      }),
    );

    const created = await h.service.createCheckpoint(
      OWNER_A.toString(),
      NOTEBOOK_1.toString(),
      PAGE_1.toString(),
      { label: 'Milestone 1' },
    );
    expect(created.snapshotType).toBe('named');
    expect(created.label).toBe('Milestone 1');
    expect(created.sourceRevision).toBe(2);

    // Double submit at same revision/label/hash -> returns existing without creating duplicate
    h.versionModel.findOne.mockReturnValueOnce(
      createQueryChain(
        makeVersionRecord({
          _id: VERSION_2,
          snapshotType: 'named',
          reason: 'checkpoint',
          label: 'Milestone 1',
          sourceRevision: 2,
        }),
      ),
    );
    const deduped = await h.service.createCheckpoint(
      OWNER_A.toString(),
      NOTEBOOK_1.toString(),
      PAGE_1.toString(),
      { label: 'Milestone 1' },
    );
    expect(deduped.id).toBe(VERSION_2.toString());
    expect(h.versionModel.create).toHaveBeenCalledTimes(1);
  });

  it('lists paginated metadata without full document payloads and retrieves individual versions', async () => {
    const h = buildHarness();
    h.notebookModel.exists.mockReturnValue(createQueryChain({ _id: NOTEBOOK_1 }));
    h.pageModel.findOne.mockReturnValue(createQueryChain(makePageRecord()));

    const findChain = createQueryChain([makeVersionRecord()]);
    h.versionModel.find.mockReturnValueOnce(findChain);
    h.versionModel.countDocuments.mockReturnValueOnce(createQueryChain(3));

    const list = await h.service.listVersions(
      OWNER_A.toString(),
      NOTEBOOK_1.toString(),
      PAGE_1.toString(),
      { page: 1, limit: 1 },
    );

    expect(findChain.select).toHaveBeenCalledWith('-document');
    expect(list.items).toHaveLength(1);
    expect(list.total).toBe(3);
    expect(list.hasMore).toBe(true);
    expect((list.items[0] as unknown as Record<string, unknown>).document).toBeUndefined();

    // Retrieve individual version
    h.versionModel.findOne.mockReturnValueOnce(createQueryChain(makeVersionRecord()));
    const single = await h.service.getVersion(
      OWNER_A.toString(),
      NOTEBOOK_1.toString(),
      PAGE_1.toString(),
      VERSION_1.toString(),
    );
    expect(single.document).toEqual(makeDoc('Historical text'));
  });

  it('enforces strict ownership and rejects cross-user and mismatched page/version access', async () => {
    const h = buildHarness();
    h.notebookModel.exists.mockReturnValue(createQueryChain(null));

    await expect(
      h.service.listVersions(OWNER_B.toString(), NOTEBOOK_1.toString(), PAGE_1.toString(), {}),
    ).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
      code: ApiErrorCode.NOT_FOUND,
    });

    // Owned notebook & page, but version belongs to another page / missing
    h.notebookModel.exists.mockReturnValue(createQueryChain({ _id: NOTEBOOK_1 }));
    h.pageModel.findOne.mockReturnValue(createQueryChain(makePageRecord({ _id: PAGE_2 })));
    h.versionModel.findOne.mockReturnValue(createQueryChain(null));

    await expect(
      h.service.getVersion(
        OWNER_A.toString(),
        NOTEBOOK_1.toString(),
        PAGE_2.toString(),
        VERSION_1.toString(),
      ),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
  });

  it('restores historical version safely, captures pre_restore snapshot, and increments revision', async () => {
    const h = buildHarness();
    const currentPage = makePageRecord({ revision: 3 });
    const targetVersion = makeVersionRecord({
      _id: VERSION_1,
      sourceRevision: 1,
      document: makeDoc('Restored content'),
    });
    const restoredPage = makePageRecord({
      revision: 4,
      title: 'Old Title',
      backgroundType: 'ruled',
      document: makeDoc('Restored content'),
    });

    h.notebookModel.exists.mockReturnValue(createQueryChain({ _id: NOTEBOOK_1 }));
    h.pageModel.findOne
      .mockReturnValueOnce(createQueryChain(currentPage)) // assertOwnedPage
      .mockReturnValueOnce(createQueryChain(currentPage)); // executeRestore read
    h.versionModel.findOne
      .mockReturnValueOnce(createQueryChain(targetVersion)) // target lookup
      .mockReturnValueOnce(createQueryChain({ contentHash: 'different' })); // latest hash
    h.versionModel.create.mockResolvedValueOnce([
      makeVersionRecord({ _id: VERSION_2, reason: 'pre_restore', sourceRevision: 3 }),
    ]);
    h.pageModel.findOneAndUpdate.mockReturnValueOnce(createQueryChain(restoredPage));
    h.versionModel.find.mockReturnValueOnce(createQueryChain([]));

    const result = await h.service.restoreVersion(
      OWNER_A.toString(),
      NOTEBOOK_1.toString(),
      PAGE_1.toString(),
      VERSION_1.toString(),
      { expectedRevision: 3 },
    );

    expect(result.page.revision).toBe(4);
    expect(result.page.title).toBe('Old Title');
    expect(result.page.backgroundType).toBe('ruled');
    expect(result.restoredFromVersionId).toBe(VERSION_1.toString());
    expect(result.preRestoreVersionId).toBe(VERSION_2.toString());
  });

  it('supports legacy pages without revision field and returns HTTP 409 Conflict when stale', async () => {
    const h = buildHarness();
    const legacyPage = makePageRecord({ revision: undefined });
    const targetVersion = makeVersionRecord({ document: makeDoc('Old text') });

    h.notebookModel.exists.mockReturnValue(createQueryChain({ _id: NOTEBOOK_1 }));
    h.pageModel.findOne
      .mockReturnValueOnce(createQueryChain(legacyPage))
      .mockReturnValueOnce(createQueryChain(null)) // stale revision filter misses
      .mockReturnValueOnce(createQueryChain({ revision: 5 })); // latest lookup for 409 payload
    h.versionModel.findOne.mockReturnValueOnce(createQueryChain(targetVersion));

    await expect(
      h.service.restoreVersion(
        OWNER_A.toString(),
        NOTEBOOK_1.toString(),
        PAGE_1.toString(),
        VERSION_1.toString(),
        { expectedRevision: 1 },
      ),
    ).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
      code: ApiErrorCode.CONFLICT,
      details: {
        conflictType: 'REVISION_CONFLICT',
        pageId: PAGE_1.toString(),
        expectedRevision: 1,
        currentRevision: 5,
      },
    });
  });

  it('rejects corrupt snapshot documents during restore before modifying the page', async () => {
    const h = buildHarness();
    h.notebookModel.exists.mockReturnValue(createQueryChain({ _id: NOTEBOOK_1 }));
    h.pageModel.findOne.mockReturnValue(createQueryChain(makePageRecord()));
    h.versionModel.findOne.mockReturnValue(
      createQueryChain(
        makeVersionRecord({
          document: { type: 'doc', version: 1, content: [{ type: 'script', content: [] }] },
        }),
      ),
    );

    await expect(
      h.service.restoreVersion(
        OWNER_A.toString(),
        NOTEBOOK_1.toString(),
        PAGE_1.toString(),
        VERSION_1.toString(),
        { expectedRevision: 2 },
      ),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
    expect(h.pageModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('prunes automatic snapshots beyond retention cap without deleting protected or named checkpoints', async () => {
    const h = buildHarness();
    const excessId = new Types.ObjectId('65f300000000000000000099');
    const protectedId = new Types.ObjectId('65f300000000000000000098');
    const autoDocs = Array.from({ length: MAX_AUTO_VERSIONS_PER_PAGE }, (_, i) => ({
      _id: new Types.ObjectId(`65f3000000000000000001${String(i).padStart(2, '0')}`),
    })).concat([{ _id: protectedId }, { _id: excessId }]);

    h.versionModel.find.mockReturnValueOnce(createQueryChain(autoDocs));

    const deletedCount = await h.service.pruneAutomaticVersions(OWNER_A, PAGE_1, [protectedId]);
    expect(deletedCount).toBe(1);
    expect(h.versionModel.deleteMany).toHaveBeenCalledWith({
      _id: { $in: [excessId] },
      ownerId: OWNER_A,
      pageId: PAGE_1,
      snapshotType: 'automatic',
    });
  });

  it('cascades deletion to page_versions on page, notebook, and multi-notebook topic deletion', async () => {
    const h = buildHarness();
    await h.service.deleteByPageInSession(OWNER_A, NOTEBOOK_1, PAGE_1);
    expect(h.versionModel.deleteMany).toHaveBeenCalledWith({
      ownerId: OWNER_A,
      notebookId: NOTEBOOK_1,
      pageId: PAGE_1,
    });

    await h.service.deleteByNotebookInSession(OWNER_A, NOTEBOOK_1);
    expect(h.versionModel.deleteMany).toHaveBeenCalledWith({
      ownerId: OWNER_A,
      notebookId: NOTEBOOK_1,
    });

    await h.service.deleteByNotebooksInSession(OWNER_A, [NOTEBOOK_1]);
    expect(h.versionModel.deleteMany).toHaveBeenCalledWith({
      ownerId: OWNER_A,
      notebookId: { $in: [NOTEBOOK_1] },
    });

    // PagesService.deletePage triggers version cascade deletion
    const pagesService = new PagesService(
      h.pageModel as never,
      h.notebookModel as never,
      h.connection as never,
      h.service,
    );
    h.notebookModel.exists.mockReturnValue(createQueryChain({ _id: NOTEBOOK_1 }));
    h.pageModel.find.mockReturnValue(
      createQueryChain([
        { _id: PAGE_1, pageNumber: 1 },
        { _id: PAGE_2, pageNumber: 2 },
      ]),
    );
    h.pageModel.findOneAndDelete.mockReturnValue(createQueryChain({ _id: PAGE_1 }));

    await pagesService.deletePage(OWNER_A.toString(), NOTEBOOK_1.toString(), PAGE_1.toString());
    expect(h.versionModel.deleteMany).toHaveBeenCalledWith({
      ownerId: OWNER_A,
      notebookId: NOTEBOOK_1,
      pageId: PAGE_1,
    });
  });

  it('throws AppException cleanly when invalid ObjectId format is supplied', async () => {
    const h = buildHarness();
    await expect(
      h.service.listVersions(OWNER_A.toString(), 'bad-id', PAGE_1.toString(), {}),
    ).rejects.toBeInstanceOf(AppException);
  });

  it('handles Mongoose-like subdocuments with circular parent references in snapshot hashing', async () => {
    const h = buildHarness();
    const headerSubdoc: Record<string, unknown> = {
      mode: 'inherit',
      text: '',
      alignment: 'left',
      toObject: () => ({ mode: 'inherit', text: '', alignment: 'left' }),
    };
    const page = makePageRecord({ headerOverride: headerSubdoc });
    headerSubdoc.$__parent = page;

    h.versionModel.findOne.mockReturnValueOnce(createQueryChain(null));
    h.versionModel.create.mockResolvedValueOnce(makeVersionRecord({ _id: VERSION_1 }));
    h.versionModel.find.mockReturnValueOnce(createQueryChain([]));

    const created = await h.service.captureAutomaticSnapshot(page as never, 'auto_edit');
    expect(created).not.toBeNull();
  });
});
