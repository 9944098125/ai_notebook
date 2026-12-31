import { Types } from 'mongoose';

import { PageObjectsService } from './page-objects.service';

describe('PageObjectsService', () => {
  const ownerId = new Types.ObjectId().toString();
  const otherOwnerId = new Types.ObjectId().toString();
  const notebookId = new Types.ObjectId().toString();
  const pageId = new Types.ObjectId().toString();
  const objectId = new Types.ObjectId().toString();
  const assetId = new Types.ObjectId().toString();
  const replacementAssetId = new Types.ObjectId().toString();

  function createService() {
    const baseDoc = {
      _id: new Types.ObjectId(objectId),
      ownerId: new Types.ObjectId(ownerId),
      notebookId: new Types.ObjectId(notebookId),
      pageId: new Types.ObjectId(pageId),
      type: 'image' as const,
      assetId: new Types.ObjectId(assetId),
      src: 'https://res.cloudinary.com/demo/image/upload/v1/sample.png',
      xMm: 20,
      yMm: 30,
      widthMm: 80,
      heightMm: 60,
      rotation: 0,
      zIndex: 1,
      layer: 'above' as const,
      opacity: 1,
      flipX: false,
      flipY: false,
      aspectLocked: true,
      crop: null,
      style: {
        borderRadius: 8,
        borderWidth: 0,
        borderColor: 'transparent',
        shadow: 'none' as const,
      },
      alt: 'Sample',
      caption: '',
      groupId: null,
      locked: false,
      revision: 1,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    };

    const objectModel = {
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(1) }),
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue([baseDoc]),
        }),
      }),
      findOne: jest.fn().mockImplementation((filter: Record<string, unknown>) => ({
        sort: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({
              exec: jest.fn().mockResolvedValue({ zIndex: 2 }),
            }),
          }),
        }),
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue({ revision: 2 }),
          }),
        }),
        exec: jest.fn().mockResolvedValue(String(filter.ownerId) === ownerId ? baseDoc : null),
      })),
      create: jest.fn().mockResolvedValue(baseDoc),
      findOneAndUpdate: jest.fn().mockImplementation((filter: Record<string, unknown>) => ({
        exec: jest
          .fn()
          .mockResolvedValue(filter.revision === 2 ? null : { ...baseDoc, xMm: 45, revision: 2 }),
      })),
      findOneAndDelete: jest.fn().mockImplementation((filter: Record<string, unknown>) => ({
        exec: jest.fn().mockResolvedValue(String(filter.ownerId) === ownerId ? baseDoc : null),
      })),
      bulkWrite: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    };

    const pageModel = {
      findOne: jest.fn().mockImplementation((filter: Record<string, unknown>) => ({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest
              .fn()
              .mockResolvedValue(
                String(filter.ownerId) === ownerId ? { width: 210, height: 297 } : null,
              ),
          }),
        }),
      })),
    };

    const assetsService = {
      getAsset: jest.fn().mockImplementation((_owner: string, id: string) =>
        Promise.resolve({
          id,
          status: 'active',
          secureUrl:
            id === replacementAssetId
              ? 'https://res.cloudinary.com/demo/image/upload/v2/replaced.png'
              : 'https://res.cloudinary.com/demo/image/upload/v1/sample.png',
        }),
      ),
      addReference: jest.fn().mockResolvedValue(null),
      removeReference: jest.fn().mockResolvedValue(null),
      replaceReference: jest.fn().mockResolvedValue(undefined),
      assertAssetsOwned: jest.fn().mockResolvedValue(undefined),
    };

    const service = new PageObjectsService(
      objectModel as never,
      pageModel as never,
      undefined,
      assetsService as never,
    );
    return { service, objectModel, pageModel, assetsService };
  }

  it('creates a positioned image object from an owned asset and increments refCount', async () => {
    const { service, assetsService } = createService();
    const created = await service.create(ownerId, notebookId, pageId, {
      assetId,
      xMm: 20,
      yMm: 30,
      widthMm: 80,
      heightMm: 60,
    });

    expect(created.assetId).toBe(assetId);
    expect(assetsService.addReference).toHaveBeenCalledTimes(1);
  });

  it('rejects cross-user access and conflicting expectedRevision updates', async () => {
    const { service } = createService();

    await expect(service.listForPage(otherOwnerId, notebookId, pageId)).rejects.toThrow(
      /not found/i,
    );

    await expect(
      service.update(ownerId, notebookId, pageId, objectId, {
        xMm: 45,
        expectedRevision: 2,
      }),
    ).rejects.toThrow(/updated in another session/i);
  });

  it('rejects invalid crop coordinates exceeding 100%', async () => {
    const { service } = createService();
    await expect(
      service.update(ownerId, notebookId, pageId, objectId, {
        crop: { x: 60, y: 10, width: 50, height: 40 },
      }),
    ).rejects.toThrow(/crop region/i);
  });

  it('duplicates and removes objects while updating asset reference counts', async () => {
    const { service, assetsService } = createService();
    await service.duplicate(ownerId, notebookId, pageId, objectId);
    expect(assetsService.addReference).toHaveBeenCalledTimes(1);

    const removed = await service.remove(ownerId, notebookId, pageId, objectId);
    expect(removed.deletedId).toBe(objectId);
    expect(assetsService.removeReference).toHaveBeenCalledTimes(1);
  });

  it('creates ink strokes and geometric shapes without requiring an assetId', async () => {
    const { service, objectModel } = createService();
    (objectModel.create as jest.Mock).mockResolvedValueOnce({
      _id: new Types.ObjectId(objectId),
      ownerId: new Types.ObjectId(ownerId),
      notebookId: new Types.ObjectId(notebookId),
      pageId: new Types.ObjectId(pageId),
      type: 'ink',
      assetId: null,
      src: '',
      xMm: 10,
      yMm: 15,
      widthMm: 40,
      heightMm: 20,
      rotation: 0,
      zIndex: 2,
      layer: 'above',
      opacity: 1,
      flipX: false,
      flipY: false,
      aspectLocked: false,
      crop: null,
      style: { borderRadius: 8, borderWidth: 0, borderColor: 'transparent', shadow: 'none' },
      ink: {
        tool: 'pen',
        color: '#1e293b',
        strokeWidthMm: 1.5,
        points: [
          { xMm: 0, yMm: 0, p: 0.5 },
          { xMm: 40, yMm: 20, p: 0.7 },
        ],
      },
      shape: null,
      alt: '',
      caption: '',
      groupId: null,
      locked: false,
      revision: 1,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const created = await service.create(ownerId, notebookId, pageId, {
      type: 'ink',
      xMm: 10,
      yMm: 15,
      widthMm: 40,
      heightMm: 20,
      ink: {
        tool: 'pen',
        color: '#1e293b',
        strokeWidthMm: 1.5,
        points: [
          { xMm: 0, yMm: 0, p: 0.5 },
          { xMm: 40, yMm: 20, p: 0.7 },
        ],
      },
    });
    expect(created.type).toBe('ink');
    expect(created.ink?.points).toHaveLength(2);
  });
});
