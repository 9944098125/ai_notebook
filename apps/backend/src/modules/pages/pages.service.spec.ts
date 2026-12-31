import { HttpStatus } from '@nestjs/common';
import { type Connection, type Model, Types } from 'mongoose';

import type { Notebook } from '../notebooks/schemas/notebook.schema';
import { PAGE_TEMPLATES } from './page-templates';
import { PAGE_REORDER_TEMP_OFFSET } from './pages.constants';
import { PagesService } from './pages.service';
import type { NotebookPage, NotebookPageDocument } from './schemas/notebook-page.schema';

const OWNER_A = new Types.ObjectId('676f1c2e9f8e4a0012345601');
const OWNER_B = new Types.ObjectId('676f1c2e9f8e4a0012345602');
const NOTEBOOK_1 = new Types.ObjectId('676f1c2e9f8e4a0012345621');
const PAGE_1 = new Types.ObjectId('676f1c2e9f8e4a0012345701');
const PAGE_2 = new Types.ObjectId('676f1c2e9f8e4a0012345702');
const PAGE_3 = new Types.ObjectId('676f1c2e9f8e4a0012345703');

function makePageDoc(overrides: Partial<Record<string, unknown>> = {}): NotebookPageDocument {
  const now = new Date('2026-12-30T10:00:00.000Z');
  return {
    _id: PAGE_1,
    ownerId: OWNER_A,
    notebookId: NOTEBOOK_1,
    title: 'Page 1',
    pageNumber: 1,
    templateId: 'blank',
    documentVersion: 1,
    revision: 1,
    document: { type: 'doc', version: 1, content: [] },
    width: 210,
    height: 297,
    unit: 'mm',
    orientation: 'portrait',
    backgroundType: 'plain',
    backgroundColor: '#fdfcf9',
    showPageNumber: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as unknown as NotebookPageDocument;
}

function createHarness(pages: NotebookPageDocument[] = [makePageDoc()]) {
  const mockSession = {
    withTransaction: jest.fn(async (fn: () => Promise<void>) => {
      await fn();
    }),
    endSession: jest.fn().mockResolvedValue(undefined),
  };

  const connection = {
    startSession: jest.fn().mockResolvedValue(mockSession),
  } as unknown as Connection;

  const notebookModel = {
    exists: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ _id: NOTEBOOK_1 }) }),
  } as unknown as Model<Notebook>;

  const pageModel = {
    countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(pages.length) }),
    create: jest.fn().mockImplementation(async (docOrDocs: unknown) => {
      if (Array.isArray(docOrDocs)) {
        return [makePageDoc(docOrDocs[0] as Record<string, unknown>)];
      }
      return makePageDoc(docOrDocs as Record<string, unknown>);
    }),
    findOne: jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest
              .fn()
              .mockResolvedValue(
                pages.length ? { pageNumber: pages[pages.length - 1]?.pageNumber ?? 1 } : null,
              ),
          }),
        }),
      }),
      exec: jest.fn().mockResolvedValue(pages[0] ?? null),
    }),
    find: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            session: jest.fn().mockReturnThis(),
            exec: jest.fn().mockResolvedValue(pages),
          }),
          exec: jest.fn().mockResolvedValue(pages),
        }),
        lean: jest.fn().mockReturnValue({
          session: jest.fn().mockReturnThis(),
          exec: jest.fn().mockResolvedValue(pages),
        }),
      }),
    }),
    findOneAndUpdate: jest
      .fn()
      .mockReturnValue({ exec: jest.fn().mockResolvedValue(pages[0] ?? null) }),
    findOneAndDelete: jest.fn().mockReturnValue({
      session: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(pages[0] ?? null),
    }),
    deleteMany: jest.fn().mockReturnValue({
      session: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue({ deletedCount: pages.length }),
    }),
    bulkWrite: jest.fn().mockResolvedValue({ modifiedCount: pages.length }),
  } as unknown as Model<NotebookPage>;

  const service = new PagesService(pageModel, notebookModel, connection);
  return { service, pageModel, notebookModel, connection, mockSession };
}

describe('PagesService', () => {
  it('lists all 9 central page templates with cloned documents', () => {
    const h = createHarness();
    const templates = h.service.listTemplates();
    expect(templates).toHaveLength(9);
    expect(templates.map((t) => t.id)).toEqual(PAGE_TEMPLATES.map((t) => t.id));
    expect(templates[0]?.defaultDocument).not.toBe(PAGE_TEMPLATES[0]?.defaultDocument);
  });

  it('creates a page from a template, appends sequentially, and retries on 11000 conflict', async () => {
    const h = createHarness([makePageDoc({ _id: PAGE_1, pageNumber: 1 })]);
    (h.pageModel.create as jest.Mock).mockRejectedValueOnce({ code: 11000 }).mockResolvedValueOnce(
      makePageDoc({
        _id: PAGE_2,
        pageNumber: 2,
        templateId: 'cornell_notes',
        title: 'Cornell Notes 2',
        backgroundType: 'ruled',
      }),
    );

    const created = await h.service.createPage(OWNER_A.toString(), NOTEBOOK_1.toString(), {
      templateId: 'cornell_notes',
    });

    expect(h.pageModel.create).toHaveBeenCalledTimes(2);
    expect(h.pageModel.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        pageNumber: 2,
        templateId: 'cornell_notes',
        title: 'Cornell Notes 2',
        document: expect.objectContaining({
          type: 'doc',
          version: 1,
          content: expect.arrayContaining([expect.objectContaining({ id: 'summary' })]),
        }),
      }),
    );
    expect(created.pageNumber).toBe(2);
    expect(created.templateId).toBe('cornell_notes');
  });

  it('rejects unknown templates, invalid dimensions, and cross-user notebooks', async () => {
    const h = createHarness();

    await expect(
      h.service.createPage(OWNER_A.toString(), NOTEBOOK_1.toString(), {
        templateId: 'nonexistent' as never,
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    await expect(
      h.service.createPage(OWNER_A.toString(), NOTEBOOK_1.toString(), {
        templateId: 'blank',
        width: 10,
        height: 200,
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    (h.notebookModel.exists as jest.Mock).mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(null),
    });
    await expect(
      h.service.listPages(OWNER_B.toString(), NOTEBOOK_1.toString()),
    ).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
    });
  });

  it('idempotently initializes page 1 for legacy notebooks without duplicates', async () => {
    const h = createHarness([]);
    (h.pageModel.countDocuments as jest.Mock).mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(0),
    });
    (h.pageModel.create as jest.Mock).mockRejectedValueOnce({ code: 11000 });

    await h.service.ensureInitialPage(OWNER_A, NOTEBOOK_1);
    expect(h.pageModel.create).toHaveBeenCalledTimes(1);
  });

  it('excludes full document payload on listPages and returns it on getPage', async () => {
    const doc = makePageDoc({
      document: {
        type: 'doc',
        version: 1,
        content: [{ id: 's1', kind: 'region', label: 'Notes' }],
      },
    });
    const h = createHarness([doc]);

    const list = await h.service.listPages(OWNER_A.toString(), NOTEBOOK_1.toString());
    expect(list).toHaveLength(1);
    expect('document' in (list[0] as unknown as Record<string, unknown>)).toBe(false);

    const single = await h.service.getPage(
      OWNER_A.toString(),
      NOTEBOOK_1.toString(),
      PAGE_1.toString(),
    );
    expect(single.document.content).toHaveLength(1);
  });

  it('updates page settings, swaps dimensions on orientation flip, and preserves document', async () => {
    const existing = makePageDoc({
      orientation: 'portrait',
      width: 210,
      height: 297,
      document: {
        type: 'doc',
        version: 1,
        content: [{ id: 'keep', kind: 'region', label: 'Keep' }],
      },
    });
    const h = createHarness([existing]);

    await h.service.updatePageSettings(
      OWNER_A.toString(),
      NOTEBOOK_1.toString(),
      PAGE_1.toString(),
      {
        title: 'Renamed Page',
        orientation: 'landscape',
        backgroundType: 'grid',
        backgroundColor: '#FFFFFF',
        showPageNumber: false,
      },
    );

    expect(h.pageModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: PAGE_1, ownerId: OWNER_A, notebookId: NOTEBOOK_1 },
      {
        $set: {
          title: 'Renamed Page',
          orientation: 'landscape',
          width: 297,
          height: 210,
          backgroundType: 'grid',
          backgroundColor: '#ffffff',
          showPageNumber: false,
          revision: 2,
        },
      },
      { new: true, runValidators: true },
    );
  });

  it('duplicates a page copying settings and document with next page number', async () => {
    const source = makePageDoc({
      title: 'Lecture 1',
      templateId: 'study_notes',
      backgroundType: 'ruled',
      width: 148,
      height: 210,
      document: { type: 'doc', version: 1, content: [{ id: 'c', kind: 'region', label: 'Notes' }] },
    });
    const h = createHarness([source]);
    const copy = await h.service.duplicatePage(
      OWNER_A.toString(),
      NOTEBOOK_1.toString(),
      PAGE_1.toString(),
    );

    expect(h.pageModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Lecture 1 (Copy)',
        pageNumber: 2,
        templateId: 'study_notes',
        width: 148,
        height: 210,
      }),
    );
    expect(copy.title).toBe('Lecture 1 (Copy)');
  });

  it('prevents deleting the final remaining page and renumbers using two-phase bulkWrite', async () => {
    const hSingle = createHarness([makePageDoc({ _id: PAGE_1, pageNumber: 1 })]);
    await expect(
      hSingle.service.deletePage(OWNER_A.toString(), NOTEBOOK_1.toString(), PAGE_1.toString()),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    const p1 = makePageDoc({ _id: PAGE_1, pageNumber: 1 });
    const p2 = makePageDoc({ _id: PAGE_2, pageNumber: 2 });
    const p3 = makePageDoc({ _id: PAGE_3, pageNumber: 3 });
    const hMulti = createHarness([p1, p2, p3]);
    const res = await hMulti.service.deletePage(
      OWNER_A.toString(),
      NOTEBOOK_1.toString(),
      PAGE_2.toString(),
    );

    expect(res.remainingCount).toBe(2);
    expect(hMulti.pageModel.bulkWrite).toHaveBeenCalledTimes(2);
    const phase1 = (hMulti.pageModel.bulkWrite as jest.Mock).mock.calls[0][0];
    const phase2 = (hMulti.pageModel.bulkWrite as jest.Mock).mock.calls[1][0];
    expect(phase1[0].updateOne.update.$set.pageNumber).toBe(PAGE_REORDER_TEMP_OFFSET + 1);
    expect(phase2[0].updateOne.update.$set.pageNumber).toBe(1);
    expect(phase2[1].updateOne.update.$set.pageNumber).toBe(2);
  });

  it('rejects duplicate, foreign, or incomplete reorder payloads and runs two-phase reorder on valid input', async () => {
    const p1 = makePageDoc({ _id: PAGE_1, pageNumber: 1 });
    const p2 = makePageDoc({ _id: PAGE_2, pageNumber: 2 });
    const h = createHarness([p1, p2]);

    await expect(
      h.service.reorderPages(OWNER_A.toString(), NOTEBOOK_1.toString(), {
        pageIds: [PAGE_1.toString(), PAGE_1.toString()],
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    await expect(
      h.service.reorderPages(OWNER_A.toString(), NOTEBOOK_1.toString(), {
        pageIds: [PAGE_1.toString()],
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    await expect(
      h.service.reorderPages(OWNER_A.toString(), NOTEBOOK_1.toString(), {
        pageIds: [PAGE_1.toString(), PAGE_3.toString()],
      }),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });

    await h.service.reorderPages(OWNER_A.toString(), NOTEBOOK_1.toString(), {
      pageIds: [PAGE_2.toString(), PAGE_1.toString()],
    });
    expect(h.pageModel.bulkWrite).toHaveBeenCalledTimes(2);
  });

  it('updates structured document atomically with expectedRevision, handles legacy docs, and rejects invalid docs', async () => {
    const existing = makePageDoc({
      title: 'Keep Title',
      backgroundType: 'grid',
      width: 148,
      revision: 1,
    });
    const h = createHarness([existing]);

    await h.service.updatePageDocument(
      OWNER_A.toString(),
      NOTEBOOK_1.toString(),
      PAGE_1.toString(),
      {
        expectedRevision: 1,
        document: {
          type: 'doc',
          version: 1,
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello world' }] }],
        },
      },
    );
    expect(h.pageModel.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: PAGE_1,
        ownerId: OWNER_A,
        notebookId: NOTEBOOK_1,
        $or: [{ revision: 1 }, { revision: { $exists: false } }],
      },
      {
        $set: {
          document: {
            type: 'doc',
            version: 1,
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello world' }] }],
          },
          documentVersion: 1,
          revision: 2,
        },
      },
      { new: true, runValidators: true },
    );

    // Missing expectedRevision must be rejected so callers cannot bypass concurrency checks.
    await expect(
      h.service.updatePageDocument(OWNER_A.toString(), NOTEBOOK_1.toString(), PAGE_1.toString(), {
        document: { type: 'doc', version: 1, content: [] },
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    await expect(
      h.service.updatePageDocument(OWNER_A.toString(), NOTEBOOK_1.toString(), PAGE_1.toString(), {
        expectedRevision: 1,
        document: { type: 'doc', version: 1, content: [{ type: 'iframe' }] },
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
  });

  it('returns 409 Conflict with safe metadata on stale expectedRevision and 404 when page missing', async () => {
    const h = createHarness([makePageDoc({ revision: 3 })]);
    (h.pageModel.findOneAndUpdate as jest.Mock).mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(null),
    });
    (h.pageModel.findOne as jest.Mock).mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({ revision: 3 }),
        }),
      }),
    });

    await expect(
      h.service.updatePageDocument(OWNER_A.toString(), NOTEBOOK_1.toString(), PAGE_1.toString(), {
        expectedRevision: 2,
        document: { type: 'doc', version: 1, content: [] },
      }),
    ).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
      details: {
        conflictType: 'REVISION_CONFLICT',
        pageId: PAGE_1.toString(),
        expectedRevision: 2,
        currentRevision: 3,
      },
    });

    // When the conditional update misses AND page does not exist for this owner, return 404.
    (h.pageModel.findOneAndUpdate as jest.Mock).mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(null),
    });
    (h.pageModel.findOne as jest.Mock).mockReturnValueOnce({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(null),
        }),
      }),
    });

    await expect(
      h.service.updatePageDocument(OWNER_A.toString(), NOTEBOOK_1.toString(), PAGE_1.toString(), {
        expectedRevision: 2,
        document: { type: 'doc', version: 1, content: [] },
      }),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
  });

  it('initializes revision 1 on new pages and supports atomic revision checks on settings updates', async () => {
    const h = createHarness([makePageDoc({ revision: 2 })]);

    const created = await h.service.createPage(OWNER_A.toString(), NOTEBOOK_1.toString(), {
      templateId: 'blank',
    });
    expect(created.revision).toBe(1);

    await h.service.updatePageSettings(
      OWNER_A.toString(),
      NOTEBOOK_1.toString(),
      PAGE_1.toString(),
      { title: 'Renamed', expectedRevision: 2 },
    );
    expect(h.pageModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: PAGE_1, ownerId: OWNER_A, notebookId: NOTEBOOK_1, revision: 2 },
      { $set: { title: 'Renamed', revision: 3 } },
      { new: true, runValidators: true },
    );
  });

  it('deletes pages by notebook and by notebook batch for cascade cleanup', async () => {
    const h = createHarness([makePageDoc()]);
    await h.service.deleteByNotebookInSession(OWNER_A, NOTEBOOK_1);
    expect(h.pageModel.deleteMany).toHaveBeenCalledWith({
      ownerId: OWNER_A,
      notebookId: NOTEBOOK_1,
    });

    await h.service.deleteByNotebooksInSession(OWNER_A, [NOTEBOOK_1]);
    expect(h.pageModel.deleteMany).toHaveBeenCalledWith({
      ownerId: OWNER_A,
      notebookId: { $in: [NOTEBOOK_1] },
    });
  });

  it('resets auto-generated titles when deleting a previous page while preserving custom titles', async () => {
    const p1 = makePageDoc({ _id: PAGE_1, pageNumber: 1, title: 'Page 1', templateId: 'blank' });
    const p2 = makePageDoc({ _id: PAGE_2, pageNumber: 2, title: 'Page 2', templateId: 'blank' });
    const p3 = makePageDoc({
      _id: PAGE_3,
      pageNumber: 3,
      title: 'React Hooks',
      templateId: 'ruled',
    });
    const h = createHarness([p1, p2, p3]);

    await h.service.deletePage(OWNER_A.toString(), NOTEBOOK_1.toString(), PAGE_1.toString());

    const finalBulkOps = (h.pageModel.bulkWrite as jest.Mock).mock.calls[1]?.[0] as Array<{
      updateOne: { filter: { _id: Types.ObjectId }; update: { $set: Record<string, unknown> } };
    }>;
    expect(finalBulkOps[0]?.updateOne.update.$set).toEqual({
      pageNumber: 1,
      title: 'Page 1',
    });
    expect(finalBulkOps[1]?.updateOne.update.$set).toEqual({
      pageNumber: 2,
    });
  });
});
