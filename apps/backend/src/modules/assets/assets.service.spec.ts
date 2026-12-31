import { createHash } from 'node:crypto';
import { HttpStatus } from '@nestjs/common';
import { Types } from 'mongoose';

import { ApiErrorCode } from '../../common/exceptions/error-codes';
import type { MediaStorage } from '../../integrations/cloudinary/cloudinary.service';
import { NotebooksService } from '../notebooks/notebooks.service';
import { UsersService } from '../users/users.service';
import { ASSET_MAX_BYTES } from './assets.constants';
import { AssetsService } from './assets.service';

const OWNER_A = new Types.ObjectId('65f000000000000000000001');
const OWNER_B = new Types.ObjectId('65f000000000000000000002');
const ASSET_1 = new Types.ObjectId('65f400000000000000000001');
const ASSET_2 = new Types.ObjectId('65f400000000000000000002');
const NOTEBOOK_1 = new Types.ObjectId('65f100000000000000000001');

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_PNG_SHA256 = createHash('sha256').update(VALID_PNG).digest('hex');

function makeFile(
  buffer: Buffer,
  mimetype = 'image/png',
  originalname = '../../evil.png',
): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname,
    encoding: '7bit',
    mimetype,
    size: buffer.length,
    buffer,
    destination: '',
    filename: '',
    path: '',
    stream: undefined as never,
  };
}

function makeAssetDoc(overrides: Record<string, unknown> = {}) {
  return {
    _id: ASSET_1,
    ownerId: OWNER_A,
    provider: 'cloudinary',
    publicId: 'souvenir/assets/img-1',
    secureUrl: 'https://res.cloudinary.com/demo/image/upload/souvenir/assets/img-1.png',
    resourceType: 'image',
    format: 'png',
    mimeType: 'image/png',
    fileSize: VALID_PNG.length,
    width: 400,
    height: 400,
    sha256: VALID_PNG_SHA256,
    refCount: 1,
    status: 'active',
    lastReferencedAt: new Date('2026-12-30T10:00:00.000Z'),
    orphanedAt: null,
    deletionAttempts: 0,
    lastError: null,
    createdAt: new Date('2026-12-30T10:00:00.000Z'),
    updatedAt: new Date('2026-12-30T10:00:00.000Z'),
    ...overrides,
  };
}

function createQueryChain<T>(value: T) {
  return {
    select: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    session: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(value),
  };
}

function buildHarness() {
  const assetModel = {
    findOne: jest.fn(),
    find: jest.fn(),
    countDocuments: jest.fn(),
    create: jest.fn(),
    findOneAndUpdate: jest.fn(),
    updateOne: jest.fn().mockReturnValue(createQueryChain({ modifiedCount: 1 })),
  };
  const userModel = {
    findOne: jest.fn().mockReturnValue(createQueryChain(null)),
    find: jest.fn().mockReturnValue(createQueryChain([])),
    countDocuments: jest.fn().mockReturnValue(createQueryChain(0)),
    updateOne: jest.fn().mockReturnValue(createQueryChain({ modifiedCount: 1 })),
    findById: jest.fn(),
    findByIdAndUpdate: jest.fn(),
  };
  const notebookModel = {
    find: jest.fn().mockReturnValue(createQueryChain([])),
    countDocuments: jest.fn().mockReturnValue(createQueryChain(0)),
    updateOne: jest.fn().mockReturnValue(createQueryChain({ modifiedCount: 1 })),
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };
  const mediaStorage: jest.Mocked<MediaStorage> = {
    uploadAvatar: jest.fn().mockResolvedValue({
      publicId: 'souvenir/avatars/a1',
      secureUrl: 'https://res.cloudinary.com/demo/image/upload/souvenir/avatars/a1.png',
      format: 'png',
      width: 400,
      height: 400,
      bytes: VALID_PNG.length,
      resourceType: 'image',
    }),
    uploadCover: jest.fn().mockResolvedValue({
      publicId: 'souvenir/notebook-covers/c1',
      secureUrl: 'https://res.cloudinary.com/demo/image/upload/souvenir/notebook-covers/c1.png',
      format: 'png',
      width: 900,
      height: 1200,
      bytes: VALID_PNG.length,
      resourceType: 'image',
    }),
    uploadAsset: jest.fn().mockResolvedValue({
      publicId: 'souvenir/assets/img-1',
      secureUrl: 'https://res.cloudinary.com/demo/image/upload/souvenir/assets/img-1.png',
      format: 'png',
      width: 400,
      height: 400,
      bytes: VALID_PNG.length,
      resourceType: 'image',
    }),
    deleteAsset: jest.fn().mockResolvedValue(undefined),
  };

  const service = new AssetsService(
    assetModel as never,
    userModel as never,
    notebookModel as never,
    mediaStorage,
  );

  return { service, assetModel, userModel, notebookModel, mediaStorage };
}

describe('AssetsService', () => {
  it('validates file size, MIME type, and magic-byte signatures on upload', async () => {
    const h = buildHarness();

    await expect(
      h.service.uploadForOwner(OWNER_A.toString(), makeFile(VALID_PNG, 'image/gif')),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    await expect(
      h.service.uploadForOwner(
        OWNER_A.toString(),
        makeFile(Buffer.from('not a real png'), 'image/png'),
      ),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    const oversized = Buffer.alloc(ASSET_MAX_BYTES + 1, 0x89);
    await expect(
      h.service.uploadForOwner(OWNER_A.toString(), makeFile(oversized, 'image/png')),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    expect(h.mediaStorage.uploadAsset).not.toHaveBeenCalled();
  });

  it('uploads new assets with UUID-safe filenames and returns optimized/thumbnail delivery URLs', async () => {
    const h = buildHarness();
    h.assetModel.findOne.mockReturnValueOnce(createQueryChain(null));
    h.assetModel.create.mockResolvedValueOnce(makeAssetDoc());

    const result = await h.service.uploadForOwner(
      OWNER_A.toString(),
      makeFile(VALID_PNG, 'image/png', '../../etc/passwd.png'),
      { context: 'general', initialRefCount: 1 },
    );

    expect(result.deduplicated).toBe(false);
    expect(result.dto.optimizedUrl).toContain('/image/upload/f_auto,q_auto/');
    expect(result.dto.thumbnailUrl).toContain('/image/upload/c_limit,w_320,f_auto,q_auto/');
    const uploadCall = (h.mediaStorage.uploadAsset as jest.Mock).mock.calls[0]?.[0] as {
      fileName?: string;
    };
    expect(uploadCall?.fileName).toMatch(/^general-[0-9a-f-]+\.png$/);
    expect(uploadCall?.fileName).not.toContain('passwd');
  });

  it('deduplicates identical SHA-256 uploads for the same owner and separates across owners', async () => {
    const h = buildHarness();
    const orphanedExisting = makeAssetDoc({
      refCount: 0,
      status: 'orphaned',
      orphanedAt: new Date(),
    });

    // Owner A re-uploads identical file -> reuses & restores orphaned asset without Cloudinary call
    h.assetModel.findOne.mockReturnValueOnce(createQueryChain(orphanedExisting));
    h.assetModel.findOneAndUpdate.mockReturnValueOnce(
      createQueryChain(makeAssetDoc({ refCount: 1, status: 'active', orphanedAt: null })),
    );

    const resA = await h.service.uploadForOwner(OWNER_A.toString(), makeFile(VALID_PNG), {
      context: 'avatar',
      initialRefCount: 1,
    });
    expect(resA.deduplicated).toBe(true);
    expect(h.mediaStorage.uploadAvatar).not.toHaveBeenCalled();

    // Owner B uploads identical bytes -> separate asset uploaded & stored for Owner B
    h.assetModel.findOne.mockReturnValueOnce(createQueryChain(null));
    h.assetModel.create.mockResolvedValueOnce(
      makeAssetDoc({ _id: ASSET_2, ownerId: OWNER_B, publicId: 'souvenir/avatars/b1' }),
    );
    const resB = await h.service.uploadForOwner(OWNER_B.toString(), makeFile(VALID_PNG), {
      context: 'avatar',
      initialRefCount: 1,
    });
    expect(resB.deduplicated).toBe(false);
    expect(h.mediaStorage.uploadAvatar).toHaveBeenCalledTimes(1);
  });

  it('reconciles concurrent duplicate upload races (11000) and cleans up extra Cloudinary upload', async () => {
    const h = buildHarness();
    h.assetModel.findOne
      .mockReturnValueOnce(createQueryChain(null)) // initial miss
      .mockReturnValueOnce(createQueryChain(makeAssetDoc({ refCount: 1 }))); // winning doc
    h.assetModel.create.mockRejectedValueOnce({ code: 11000 });
    h.assetModel.findOneAndUpdate.mockReturnValueOnce(
      createQueryChain(makeAssetDoc({ refCount: 2 })),
    );

    const result = await h.service.uploadForOwner(OWNER_A.toString(), makeFile(VALID_PNG), {
      context: 'cover',
      initialRefCount: 1,
    });

    expect(result.deduplicated).toBe(true);
    expect(result.dto.refCount).toBe(2);
    expect(h.mediaStorage.deleteAsset).toHaveBeenCalledWith('souvenir/notebook-covers/c1');
  });

  it('handles Cloudinary failures and cleans up Cloudinary when DB persistence fails', async () => {
    const h = buildHarness();
    h.assetModel.findOne.mockReturnValue(createQueryChain(null));

    (h.mediaStorage.uploadAsset as jest.Mock).mockRejectedValueOnce(new Error('Cloudinary 502'));
    await expect(h.service.uploadForOwner(OWNER_A.toString(), makeFile(VALID_PNG))).rejects.toThrow(
      'Cloudinary 502',
    );
    expect(h.assetModel.create).not.toHaveBeenCalled();

    (h.mediaStorage.uploadAsset as jest.Mock).mockResolvedValueOnce({
      publicId: 'souvenir/assets/to-rollback',
      secureUrl: 'https://res.cloudinary.com/demo/image/upload/to-rollback.png',
    });
    h.assetModel.create.mockRejectedValueOnce(new Error('Mongo write failed'));
    await expect(h.service.uploadForOwner(OWNER_A.toString(), makeFile(VALID_PNG))).rejects.toThrow(
      'Mongo write failed',
    );
    expect(h.mediaStorage.deleteAsset).toHaveBeenCalledWith('souvenir/assets/to-rollback');
  });

  it('enforces owner-scoped asset retrieval and rejects cross-user access with 404', async () => {
    const h = buildHarness();
    h.assetModel.findOne.mockReturnValueOnce(createQueryChain(null));

    await expect(h.service.getAsset(OWNER_B.toString(), ASSET_1.toString())).rejects.toMatchObject({
      status: HttpStatus.NOT_FOUND,
      code: ApiErrorCode.NOT_FOUND,
    });
  });

  it('manages reference counting transitions cleanly and recalculates drifted counts', async () => {
    const h = buildHarness();
    // Decrement 2 -> 1 stays active
    h.assetModel.findOneAndUpdate.mockReturnValueOnce(
      createQueryChain(makeAssetDoc({ refCount: 1 })),
    );
    const stillActive = await h.service.removeReference(OWNER_A, ASSET_1);
    expect(stillActive?.status).toBe('active');

    // Decrement 1 -> 0 transitions to orphaned without deleting Cloudinary
    h.assetModel.findOneAndUpdate
      .mockReturnValueOnce(createQueryChain(null))
      .mockReturnValueOnce(
        createQueryChain(makeAssetDoc({ refCount: 0, status: 'orphaned', orphanedAt: new Date() })),
      );
    const orphaned = await h.service.removeReference(OWNER_A, ASSET_1);
    expect(orphaned?.status).toBe('orphaned');
    expect(h.mediaStorage.deleteAsset).not.toHaveBeenCalled();

    // Recalculate fixes drifted refCount
    h.assetModel.find.mockReturnValueOnce(
      createQueryChain([makeAssetDoc({ _id: ASSET_1, refCount: 5, status: 'active' })]),
    );
    h.userModel.findOne.mockReturnValueOnce(createQueryChain({ avatarAssetId: ASSET_1 }));
    h.notebookModel.find.mockReturnValueOnce(createQueryChain([]));
    const updated = await h.service.recalculateReferenceCounts(OWNER_A);
    expect(updated).toBe(1);
    expect(h.assetModel.updateOne).toHaveBeenCalledWith(
      { _id: ASSET_1, ownerId: OWNER_A },
      expect.objectContaining({
        $set: expect.objectContaining({ refCount: 1, status: 'active' }),
      }),
    );
  });

  it('orphan cleanup enforces grace period, rechecks live refs, prevents concurrent double-delete, and tracks errors', async () => {
    const h = buildHarness();
    const expiredOrphan = makeAssetDoc({
      _id: ASSET_1,
      refCount: 0,
      status: 'orphaned',
      orphanedAt: new Date(Date.now() - 48 * 60 * 60 * 1000),
    });
    const concurrentSkipped = makeAssetDoc({
      _id: ASSET_2,
      refCount: 0,
      status: 'orphaned',
      orphanedAt: new Date(Date.now() - 48 * 60 * 60 * 1000),
    });

    // Case 1: Live reference found during recheck -> restores active, skips Cloudinary delete
    h.assetModel.find.mockReturnValueOnce(createQueryChain([expiredOrphan, concurrentSkipped]));
    h.assetModel.findOneAndUpdate
      .mockReturnValueOnce(createQueryChain({ ...expiredOrphan, status: 'deleting' }))
      .mockReturnValueOnce(createQueryChain(null)); // second candidate already claimed by another worker
    h.userModel.countDocuments.mockReturnValueOnce(createQueryChain(1));
    h.notebookModel.countDocuments.mockReturnValueOnce(createQueryChain(0));

    const res1 = await h.service.runOrphanCleanup();
    expect(res1).toEqual({ scanned: 2, deleted: 0, skipped: 2, failed: 0 });
    expect(h.mediaStorage.deleteAsset).not.toHaveBeenCalled();

    // Case 2: No live references, Cloudinary delete succeeds -> status 'deleted'
    h.assetModel.find.mockReturnValueOnce(createQueryChain([expiredOrphan]));
    h.assetModel.findOneAndUpdate.mockReturnValueOnce(
      createQueryChain({ ...expiredOrphan, status: 'deleting' }),
    );
    h.userModel.countDocuments.mockReturnValueOnce(createQueryChain(0));
    h.notebookModel.countDocuments.mockReturnValueOnce(createQueryChain(0));
    const res2 = await h.service.runOrphanCleanup();
    expect(res2).toEqual({ scanned: 1, deleted: 1, skipped: 0, failed: 0 });
    expect(h.mediaStorage.deleteAsset).toHaveBeenCalledWith(expiredOrphan.publicId);

    // Case 3: Cloudinary delete throws -> status 'failed', deletionAttempts incremented
    h.assetModel.find.mockReturnValueOnce(createQueryChain([expiredOrphan]));
    h.assetModel.findOneAndUpdate.mockReturnValueOnce(
      createQueryChain({ ...expiredOrphan, status: 'deleting' }),
    );
    h.userModel.countDocuments.mockReturnValueOnce(createQueryChain(0));
    h.notebookModel.countDocuments.mockReturnValueOnce(createQueryChain(0));
    h.mediaStorage.deleteAsset.mockRejectedValueOnce(new Error('Network timeout'));

    const res3 = await h.service.runOrphanCleanup();
    expect(res3).toEqual({ scanned: 1, deleted: 0, skipped: 0, failed: 1 });
    expect(h.assetModel.updateOne).toHaveBeenCalledWith(
      { _id: ASSET_1 },
      expect.objectContaining({
        $set: expect.objectContaining({ status: 'failed' }),
        $inc: { deletionAttempts: 1 },
      }),
    );
  });

  it('migrates legacy avatarPublicId and coverImagePublicId idempotently', async () => {
    const h = buildHarness();
    h.userModel.find.mockReturnValueOnce(
      createQueryChain([
        {
          _id: OWNER_A,
          avatar: 'https://res.cloudinary.com/demo/image/upload/legacy-avatar.png',
          avatarPublicId: 'souvenir/avatars/legacy-avatar',
        },
      ]),
    );
    h.notebookModel.find.mockReturnValueOnce(
      createQueryChain([
        {
          _id: NOTEBOOK_1,
          ownerId: OWNER_A,
          coverImageUrl: 'https://res.cloudinary.com/demo/image/upload/legacy-cover.webp',
          coverImagePublicId: 'souvenir/notebook-covers/legacy-cover',
        },
      ]),
    );
    h.assetModel.findOne.mockReturnValue(createQueryChain(null));
    h.assetModel.create
      .mockResolvedValueOnce(
        makeAssetDoc({ _id: ASSET_1, publicId: 'souvenir/avatars/legacy-avatar' }),
      )
      .mockResolvedValueOnce(
        makeAssetDoc({ _id: ASSET_2, publicId: 'souvenir/notebook-covers/legacy-cover' }),
      );
    h.assetModel.find.mockReturnValueOnce(createQueryChain([]));

    const res = await h.service.migrateExistingAssets();
    expect(res).toEqual({
      usersScanned: 1,
      notebooksScanned: 1,
      assetsCreated: 2,
      referencesUpdated: 2,
      errors: 0,
    });

    // Re-running migration when no un-migrated records remain is a safe no-op
    h.userModel.find.mockReturnValueOnce(createQueryChain([]));
    h.notebookModel.find.mockReturnValueOnce(createQueryChain([]));
    const rerun = await h.service.migrateExistingAssets();
    expect(rerun).toEqual({
      usersScanned: 0,
      notebooksScanned: 0,
      assetsCreated: 0,
      referencesUpdated: 0,
      errors: 0,
    });
  });

  it('integrates avatar and notebook cover replacement cleanly via AssetsService', async () => {
    const h = buildHarness();
    const uploadForOwnerSpy = jest.spyOn(h.service, 'uploadForOwner').mockResolvedValue({
      asset: makeAssetDoc({ _id: ASSET_2, publicId: 'souvenir/avatars/new' }) as never,
      dto: {} as never,
      deduplicated: false,
    });
    const removeRefSpy = jest.spyOn(h.service, 'removeReference').mockResolvedValue(null);

    const usersService = new UsersService(
      h.userModel as never,
      {} as never,
      {} as never,
      h.mediaStorage,
      h.service,
    );
    h.userModel.findById.mockReturnValueOnce(
      createQueryChain({
        _id: OWNER_A,
        avatarPublicId: 'souvenir/avatars/old',
        avatarAssetId: ASSET_1,
      }),
    );
    h.userModel.findByIdAndUpdate.mockReturnValueOnce(
      createQueryChain({
        _id: OWNER_A,
        firstName: 'A',
        lastName: 'B',
        email: 'a@example.com',
        phone: '+14155550101',
        avatar: 'https://res.cloudinary.com/demo/image/upload/souvenir/assets/img-1.png',
        status: 'active',
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    );

    await usersService.uploadAvatar(OWNER_A.toString(), makeFile(VALID_PNG));
    expect(uploadForOwnerSpy).toHaveBeenCalledWith(
      OWNER_A.toString(),
      expect.anything(),
      expect.objectContaining({ context: 'avatar', initialRefCount: 1 }),
    );
    expect(removeRefSpy).toHaveBeenCalledWith(OWNER_A.toString(), ASSET_1);

    // NotebooksService cover replacement decrements previous coverAssetId
    const notebooksService = new NotebooksService(
      h.notebookModel as never,
      {} as never,
      h.mediaStorage,
      { startSession: jest.fn().mockResolvedValue(null) } as never,
      {} as never,
      h.service,
    );
    h.notebookModel.findOne.mockReturnValueOnce(
      createQueryChain({
        _id: NOTEBOOK_1,
        ownerId: OWNER_A,
        coverImagePublicId: 'souvenir/notebook-covers/old',
        coverAssetId: ASSET_1,
      }),
    );
    h.notebookModel.findOneAndUpdate.mockReturnValueOnce(
      createQueryChain({
        _id: NOTEBOOK_1,
        ownerId: OWNER_A,
        topicId: null,
        title: 'Book',
        description: '',
        subtitle: '',
        coverType: 'image',
        coverColor: 'sage',
        coverGradient: 'forest',
        coverPattern: 'dots',
        coverIcon: 'book',
        coverImageUrl: 'https://res.cloudinary.com/demo/image/upload/souvenir/assets/img-1.png',
        isFavorite: false,
        sortOrder: 0,
        lastOpenedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    );

    await notebooksService.uploadCover(
      OWNER_A.toString(),
      NOTEBOOK_1.toString(),
      makeFile(VALID_PNG),
    );
    expect(removeRefSpy).toHaveBeenCalledWith(OWNER_A, ASSET_1);
  });
});
