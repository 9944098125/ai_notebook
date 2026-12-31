import { createHash } from 'node:crypto';
import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type ClientSession, type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import {
  MEDIA_STORAGE,
  type MediaStorage,
  type UploadedAvatarAsset,
} from '../../integrations/cloudinary/cloudinary.service';
import { Notebook } from '../notebooks/schemas/notebook.schema';
import { PageObject } from '../page-objects/schemas/page-object.schema';
import { extractEmbeddedAssetIds } from '../pages/page-document.validator';
import { NotebookPage } from '../pages/schemas/notebook-page.schema';
import { ReusableBlock } from '../reusable-blocks/schemas/reusable-block.schema';
import { User } from '../users/schemas/user.schema';
import {
  ASSET_CLEANUP_BATCH_LIMIT,
  ASSET_LIST_DEFAULT_LIMIT,
  ASSET_LIST_MAX_LIMIT,
  ASSET_ORPHAN_GRACE_PERIOD_MS,
  type AssetUploadContext,
} from './assets.constants';
import {
  type AssetDto,
  type ListAssetsQueryDto,
  type PaginatedAssetsDto,
  toAssetDto,
} from './dto/assets.dto';
import { Asset, type AssetDocument } from './schemas/asset.schema';
import { validateAndHashAssetFile } from './utils/asset-validation.util';

export interface UploadAssetResult {
  asset: AssetDocument;
  dto: AssetDto;
  deduplicated: boolean;
}

export interface OrphanCleanupResult {
  scanned: number;
  deleted: number;
  skipped: number;
  failed: number;
}

export interface AssetMigrationResult {
  usersScanned: number;
  notebooksScanned: number;
  assetsCreated: number;
  referencesUpdated: number;
  errors: number;
}

function toObjectId(id: string, fieldName: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      `Invalid ${fieldName} format.`,
      HttpStatus.BAD_REQUEST,
    );
  }
  return new Types.ObjectId(id);
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000
  );
}

function inferMimeFromUrlOrPublicId(publicId: string, secureUrl: string): string {
  const combined = `${publicId} ${secureUrl}`.toLowerCase();
  if (combined.includes('.png')) return 'image/png';
  if (combined.includes('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function inferFormatFromMime(mimeType: string): 'jpg' | 'png' | 'webp' {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}

@Injectable()
export class AssetsService {
  private readonly logger = new Logger(AssetsService.name);

  constructor(
    @InjectModel(Asset.name) private readonly assetModel: Model<Asset>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(Notebook.name) private readonly notebookModel: Model<Notebook>,
    @Inject(MEDIA_STORAGE) private readonly mediaStorage: MediaStorage,
    @Optional() @InjectModel(NotebookPage.name) private readonly pageModel?: Model<NotebookPage>,
    @Optional()
    @InjectModel(PageObject.name)
    private readonly pageObjectModel?: Model<PageObject>,
    @Optional()
    @InjectModel(ReusableBlock.name)
    private readonly reusableBlockModel?: Model<ReusableBlock>,
  ) {}

  /**
   * Centralized, owner-scoped secure upload pipeline with:
   * 1. Size, MIME, and binary magic-byte validation
   * 2. SHA-256 hashing & owner-scoped deduplication
   * 3. Cloudinary upload only when no live/reusable asset matches
   * 4. Concurrent duplicate race reconciliation + DB-failure Cloudinary cleanup
   */
  async uploadForOwner(
    ownerId: string,
    file: Express.Multer.File | undefined,
    options?: {
      context?: AssetUploadContext;
      initialRefCount?: number;
      session?: ClientSession;
    },
  ): Promise<UploadAssetResult> {
    const context = options?.context ?? 'general';
    const initialRefCount = Math.max(0, options?.initialRefCount ?? 0);
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const validated = validateAndHashAssetFile(file, context);

    const existing = await this.findReusableByHash(ownerOid, validated.sha256, options?.session);
    if (existing) {
      const reused =
        initialRefCount > 0
          ? await this.incrementReferenceInternal(
              ownerOid,
              existing._id,
              initialRefCount,
              options?.session,
            )
          : existing;
      return {
        asset: reused,
        dto: toAssetDto(reused),
        deduplicated: true,
      };
    }

    const uploaded = await this.uploadToProvider(ownerId, validated, context);
    const now = new Date();

    const payload = {
      ownerId: ownerOid,
      provider: 'cloudinary' as const,
      publicId: uploaded.publicId,
      secureUrl: uploaded.secureUrl,
      resourceType: 'image' as const,
      format: uploaded.format ?? validated.format,
      mimeType: validated.mimeType,
      fileSize: uploaded.bytes ?? validated.fileSize,
      width: uploaded.width ?? null,
      height: uploaded.height ?? null,
      sha256: validated.sha256,
      refCount: initialRefCount,
      status: initialRefCount > 0 ? ('active' as const) : ('orphaned' as const),
      lastReferencedAt: initialRefCount > 0 ? now : null,
      orphanedAt: initialRefCount > 0 ? null : now,
      deletionAttempts: 0,
      lastError: null,
    };

    try {
      let created: AssetDocument | undefined;
      if (options?.session) {
        const [doc] = await this.assetModel.create([payload], { session: options.session });
        created = doc;
      } else {
        created = await this.assetModel.create(payload);
      }

      if (!created) {
        throw new AppException(
          ApiErrorCode.INTERNAL_ERROR,
          'Could not persist asset metadata.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      return {
        asset: created,
        dto: toAssetDto(created),
        deduplicated: false,
      };
    } catch (error: unknown) {
      // Always clean up the just-uploaded Cloudinary object on DB failure or dedup race loss.
      await this.safeDeleteFromProvider(uploaded.publicId);

      if (isDuplicateKeyError(error)) {
        const winner = await this.findReusableByHash(ownerOid, validated.sha256, options?.session);
        if (winner) {
          const reused =
            initialRefCount > 0
              ? await this.incrementReferenceInternal(
                  ownerOid,
                  winner._id,
                  initialRefCount,
                  options?.session,
                )
              : winner;
          return {
            asset: reused,
            dto: toAssetDto(reused),
            deduplicated: true,
          };
        }
      }

      throw error;
    }
  }

  async listAssets(ownerId: string, query: ListAssetsQueryDto): Promise<PaginatedAssetsDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(
      ASSET_LIST_MAX_LIMIT,
      Math.max(1, query.limit ?? ASSET_LIST_DEFAULT_LIMIT),
    );
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      ownerId: ownerOid,
      status: query.status ?? { $in: ['active', 'orphaned'] },
    };
    if (query.resourceType) {
      filter.resourceType = query.resourceType;
    }

    const [items, total] = await Promise.all([
      this.assetModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).exec(),
      this.assetModel.countDocuments(filter).exec(),
    ]);

    return {
      items: items.map(toAssetDto),
      total,
      page,
      limit,
      hasMore: skip + items.length < total,
    };
  }

  async getAsset(ownerId: string, assetId: string): Promise<AssetDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const assetOid = toObjectId(assetId, 'assetId');

    const asset = await this.assetModel.findOne({ _id: assetOid, ownerId: ownerOid }).exec();
    if (!asset) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Asset not found.', HttpStatus.NOT_FOUND);
    }
    return toAssetDto(asset);
  }

  /**
   * Verifies that every referenced asset ID exists, is not deleted, and belongs to `ownerId`.
   * Rejects cross-user asset embedding attempts cleanly.
   */
  async assertAssetsOwned(ownerId: string, assetIds: readonly string[]): Promise<void> {
    if (assetIds.length === 0) return;
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const uniqueIds = Array.from(new Set(assetIds));
    const oids = uniqueIds.map((id) => toObjectId(id, 'assetId'));

    const ownedCount = await this.assetModel
      .countDocuments({
        _id: { $in: oids },
        ownerId: ownerOid,
        status: { $in: ['active', 'orphaned'] },
      })
      .exec();

    if (ownedCount !== uniqueIds.length) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'One or more embedded media assets were not found or do not belong to your account.',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  async addReference(
    ownerId: string | Types.ObjectId,
    assetId: string | Types.ObjectId,
    session?: ClientSession,
  ): Promise<AssetDocument | null> {
    const ownerOid = typeof ownerId === 'string' ? toObjectId(ownerId, 'ownerId') : ownerId;
    const assetOid = typeof assetId === 'string' ? toObjectId(assetId, 'assetId') : assetId;

    return this.incrementReferenceInternal(ownerOid, assetOid, 1, session);
  }

  /**
   * Decrements an asset's reference count atomically (clamped at 0).
   * When effective references reach 0, transitions to `orphaned` with `orphanedAt = now`
   * without immediately deleting the remote Cloudinary resource.
   */
  async removeReference(
    ownerId: string | Types.ObjectId,
    assetId: string | Types.ObjectId | null | undefined,
    session?: ClientSession,
  ): Promise<AssetDocument | null> {
    if (!assetId) return null;
    const ownerOid = typeof ownerId === 'string' ? toObjectId(ownerId, 'ownerId') : ownerId;
    const assetOid = typeof assetId === 'string' ? toObjectId(assetId, 'assetId') : assetId;

    const now = new Date();

    // Decrement active asset where refCount > 1 -> stays active
    const decrementedActive = await this.assetModel
      .findOneAndUpdate(
        {
          _id: assetOid,
          ownerId: ownerOid,
          status: { $in: ['active', 'orphaned'] },
          refCount: { $gt: 1 },
        },
        { $inc: { refCount: -1 } },
        { new: true, ...(session ? { session } : {}) },
      )
      .exec();

    if (decrementedActive) {
      return decrementedActive;
    }

    // Otherwise transition 1 (or 0) -> 0 and mark orphaned
    return this.assetModel
      .findOneAndUpdate(
        {
          _id: assetOid,
          ownerId: ownerOid,
          status: { $in: ['active', 'orphaned'] },
          refCount: { $lte: 1 },
        },
        {
          $set: {
            refCount: 0,
            status: 'orphaned',
            orphanedAt: now,
          },
        },
        { new: true, ...(session ? { session } : {}) },
      )
      .exec();
  }

  async replaceReference(
    ownerId: string | Types.ObjectId,
    previousAssetId: string | Types.ObjectId | null | undefined,
    nextAssetId: string | Types.ObjectId | null | undefined,
    session?: ClientSession,
  ): Promise<void> {
    const prevStr = previousAssetId ? previousAssetId.toString() : null;
    const nextStr = nextAssetId ? nextAssetId.toString() : null;
    if (prevStr === nextStr) return;

    if (nextAssetId) {
      await this.addReference(ownerId, nextAssetId, session);
    }
    if (previousAssetId) {
      await this.removeReference(ownerId, previousAssetId, session);
    }
  }

  /**
   * Reconciles `refCount` and `status` for all live assets owned by `ownerId`
   * by counting actual references in `users` and `notebooks`.
   */
  async recalculateReferenceCounts(ownerId: string | Types.ObjectId): Promise<number> {
    const ownerOid = typeof ownerId === 'string' ? toObjectId(ownerId, 'ownerId') : ownerId;
    const [assets, userRef, notebookRefs, pageDocs, objectRefs, blockDocs] = await Promise.all([
      this.assetModel.find({ ownerId: ownerOid, status: { $in: ['active', 'orphaned'] } }).exec(),
      this.userModel.findOne({ _id: ownerOid }).select('avatarAssetId').lean().exec(),
      this.notebookModel
        .find({ ownerId: ownerOid, coverAssetId: { $ne: null } })
        .select('coverAssetId')
        .lean()
        .exec(),
      this.pageModel
        ? this.pageModel.find({ ownerId: ownerOid }).select('document').lean().exec()
        : Promise.resolve([]),
      this.pageObjectModel
        ? this.pageObjectModel.find({ ownerId: ownerOid }).select('assetId').lean().exec()
        : Promise.resolve([]),
      this.reusableBlockModel
        ? this.reusableBlockModel.find({ ownerId: ownerOid }).select('content').lean().exec()
        : Promise.resolve([]),
    ]);

    const counts = new Map<string, number>();
    if (userRef?.avatarAssetId) {
      const id = userRef.avatarAssetId.toString();
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    for (const nb of notebookRefs) {
      if (nb.coverAssetId) {
        const id = nb.coverAssetId.toString();
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    for (const page of pageDocs) {
      for (const id of extractEmbeddedAssetIds(page.document)) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    for (const obj of objectRefs) {
      if (obj.assetId) {
        const id = obj.assetId.toString();
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    for (const block of blockDocs) {
      for (const id of extractEmbeddedAssetIds({ type: 'doc', content: block.content })) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }

    let updatedCount = 0;
    const now = new Date();
    for (const asset of assets) {
      const expected = counts.get(asset._id.toString()) ?? 0;
      const expectedStatus = expected > 0 ? 'active' : 'orphaned';
      if (asset.refCount !== expected || asset.status !== expectedStatus) {
        await this.assetModel
          .updateOne(
            { _id: asset._id, ownerId: ownerOid },
            {
              $set: {
                refCount: expected,
                status: expectedStatus,
                orphanedAt: expected === 0 ? (asset.orphanedAt ?? now) : null,
                lastReferencedAt:
                  expected > 0 ? (asset.lastReferencedAt ?? now) : asset.lastReferencedAt,
              },
            },
          )
          .exec();
        updatedCount += 1;
      }
    }
    return updatedCount;
  }

  /**
   * Idempotent backfill migration for legacy `users.avatarPublicId` and
   * `notebooks.coverImagePublicId` references. Safe to run repeatedly.
   */
  async migrateExistingAssets(): Promise<AssetMigrationResult> {
    let usersScanned = 0;
    let notebooksScanned = 0;
    let assetsCreated = 0;
    let referencesUpdated = 0;
    let errors = 0;
    const touchedOwners = new Set<string>();

    const legacyUsers = await this.userModel
      .find({
        avatarPublicId: { $exists: true, $nin: [null, ''] },
        $or: [{ avatarAssetId: null }, { avatarAssetId: { $exists: false } }],
      })
      .select('_id avatar avatarPublicId')
      .lean()
      .exec();

    for (const user of legacyUsers) {
      usersScanned += 1;
      try {
        const publicId = user.avatarPublicId as string;
        const secureUrl = user.avatar ?? '';
        const { asset, created } = await this.upsertLegacyAssetRecord(
          user._id,
          publicId,
          secureUrl,
        );
        if (created) assetsCreated += 1;
        await this.userModel
          .updateOne({ _id: user._id }, { $set: { avatarAssetId: asset._id } })
          .exec();
        referencesUpdated += 1;
        touchedOwners.add(user._id.toString());
      } catch (err: unknown) {
        errors += 1;
        this.logger.warn(
          `Avatar asset backfill failed for user=${user._id.toString()} (${err instanceof Error ? err.name : 'UnknownError'})`,
        );
      }
    }

    const legacyNotebooks = await this.notebookModel
      .find({
        coverImagePublicId: { $exists: true, $nin: [null, ''] },
        $or: [{ coverAssetId: null }, { coverAssetId: { $exists: false } }],
      })
      .select('_id ownerId coverImageUrl coverImagePublicId')
      .lean()
      .exec();

    for (const nb of legacyNotebooks) {
      notebooksScanned += 1;
      try {
        const publicId = nb.coverImagePublicId as string;
        const secureUrl = nb.coverImageUrl ?? '';
        const { asset, created } = await this.upsertLegacyAssetRecord(
          nb.ownerId,
          publicId,
          secureUrl,
        );
        if (created) assetsCreated += 1;
        await this.notebookModel
          .updateOne({ _id: nb._id }, { $set: { coverAssetId: asset._id } })
          .exec();
        referencesUpdated += 1;
        touchedOwners.add(nb.ownerId.toString());
      } catch (err: unknown) {
        errors += 1;
        this.logger.warn(
          `Cover asset backfill failed for notebook=${nb._id.toString()} (${err instanceof Error ? err.name : 'UnknownError'})`,
        );
      }
    }

    for (const ownerId of touchedOwners) {
      await this.recalculateReferenceCounts(ownerId);
    }

    return { usersScanned, notebooksScanned, assetsCreated, referencesUpdated, errors };
  }

  /**
   * Safe, concurrent-worker-proof orphan cleanup:
   * - Only processes assets with `status: 'orphaned'`, `refCount: 0`, and `orphanedAt <= cutoff`.
   * - Atomically claims each candidate (`orphaned` -> `deleting`) so parallel workers cannot double-delete.
   * - Rechecks live `users` and `notebooks` references immediately before calling Cloudinary.
   * - Marks `deleted` on success or `failed` with attempt counter on Cloudinary error.
   */
  async runOrphanCleanup(options?: {
    gracePeriodMs?: number;
    batchLimit?: number;
    ownerId?: string;
  }): Promise<OrphanCleanupResult> {
    const graceMs = Math.max(0, options?.gracePeriodMs ?? ASSET_ORPHAN_GRACE_PERIOD_MS);
    const limit = Math.max(1, options?.batchLimit ?? ASSET_CLEANUP_BATCH_LIMIT);
    const cutoff = new Date(Date.now() - graceMs);

    const query: Record<string, unknown> = {
      status: 'orphaned',
      refCount: 0,
      orphanedAt: { $ne: null, $lte: cutoff },
    };
    if (options?.ownerId) {
      query.ownerId = toObjectId(options.ownerId, 'ownerId');
    }

    const candidates = await this.assetModel
      .find(query)
      .sort({ orphanedAt: 1, _id: 1 })
      .limit(limit)
      .select('_id')
      .lean()
      .exec();

    let scanned = 0;
    let deleted = 0;
    let skipped = 0;
    let failed = 0;

    for (const candidate of candidates) {
      scanned += 1;
      // Atomic claim prevents concurrent cleanup workers from processing the same asset.
      const claimed = await this.assetModel
        .findOneAndUpdate(
          {
            _id: candidate._id,
            status: 'orphaned',
            refCount: 0,
            orphanedAt: { $ne: null, $lte: cutoff },
          },
          { $set: { status: 'deleting' } },
          { new: true },
        )
        .exec();

      if (!claimed) {
        skipped += 1;
        continue;
      }

      // Mandatory live-reference recheck right before deleting remote media.
      const liveRefs = await this.countLiveReferencesForAsset(claimed.ownerId, claimed._id);

      if (liveRefs > 0) {
        await this.assetModel
          .updateOne(
            { _id: claimed._id },
            {
              $set: {
                status: 'active',
                refCount: liveRefs,
                orphanedAt: null,
                lastReferencedAt: new Date(),
              },
            },
          )
          .exec();
        skipped += 1;
        continue;
      }

      try {
        await this.mediaStorage.deleteAsset(claimed.publicId);
        await this.assetModel
          .updateOne({ _id: claimed._id }, { $set: { status: 'deleted', lastError: null } })
          .exec();
        deleted += 1;
      } catch (err: unknown) {
        const errMessage = err instanceof Error ? err.name : 'CloudinaryDeleteError';
        await this.assetModel
          .updateOne(
            { _id: claimed._id },
            {
              $set: { status: 'failed', lastError: errMessage.slice(0, 240) },
              $inc: { deletionAttempts: 1 },
            },
          )
          .exec();
        failed += 1;
        this.logger.warn(
          `Orphan asset cleanup failed for asset=${claimed._id.toString()} (${errMessage})`,
        );
      }
    }

    if (scanned > 0) {
      this.logger.log(
        `Orphan cleanup summary: scanned=${scanned} deleted=${deleted} skipped=${skipped} failed=${failed}`,
      );
    }

    return { scanned, deleted, skipped, failed };
  }

  async deleteUnusedAsset(
    ownerId: string,
    assetId: string,
  ): Promise<{ message: string; deletedId: string }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const assetOid = toObjectId(assetId, 'assetId');

    const asset = await this.assetModel.findOne({ _id: assetOid, ownerId: ownerOid }).exec();
    if (!asset || asset.status === 'deleted') {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Asset not found.', HttpStatus.NOT_FOUND);
    }

    const liveRefs = await this.countLiveReferencesForAsset(ownerOid, assetOid);
    if (liveRefs > 0) {
      await this.assetModel
        .updateOne(
          { _id: assetOid },
          { $set: { status: 'active', refCount: liveRefs, orphanedAt: null } },
        )
        .exec();
      throw new AppException(
        ApiErrorCode.CONFLICT,
        'Asset is still referenced by one or more pages, notebooks, or your profile and cannot be deleted.',
        HttpStatus.CONFLICT,
      );
    }

    await this.mediaStorage.deleteAsset(asset.publicId);
    await this.assetModel
      .updateOne({ _id: assetOid }, { $set: { status: 'deleted', refCount: 0, lastError: null } })
      .exec();

    return {
      message: 'Asset deleted.',
      deletedId: assetOid.toString(),
    };
  }

  private async countLiveReferencesForAsset(
    ownerOid: Types.ObjectId,
    assetOid: Types.ObjectId,
  ): Promise<number> {
    const assetHex = assetOid.toString();
    const [userRefs, notebookRefs, objectRefs, pageDocs, blockDocs] = await Promise.all([
      this.userModel.countDocuments({ _id: ownerOid, avatarAssetId: assetOid }).exec(),
      this.notebookModel.countDocuments({ ownerId: ownerOid, coverAssetId: assetOid }).exec(),
      this.pageObjectModel
        ? this.pageObjectModel.countDocuments({ ownerId: ownerOid, assetId: assetOid }).exec()
        : Promise.resolve(0),
      this.pageModel
        ? this.pageModel.find({ ownerId: ownerOid }).select('document').lean().exec()
        : Promise.resolve([]),
      this.reusableBlockModel
        ? this.reusableBlockModel.find({ ownerId: ownerOid }).select('content').lean().exec()
        : Promise.resolve([]),
    ]);

    let embeddedRefs = 0;
    for (const page of pageDocs) {
      if (extractEmbeddedAssetIds(page.document).includes(assetHex)) {
        embeddedRefs += 1;
      }
    }
    for (const block of blockDocs) {
      if (extractEmbeddedAssetIds({ type: 'doc', content: block.content }).includes(assetHex)) {
        embeddedRefs += 1;
      }
    }

    return userRefs + notebookRefs + objectRefs + embeddedRefs;
  }

  private async upsertLegacyAssetRecord(
    ownerOid: Types.ObjectId,
    publicId: string,
    secureUrl: string,
  ): Promise<{ asset: AssetDocument; created: boolean }> {
    const existingByPublicId = await this.assetModel
      .findOne({
        ownerId: ownerOid,
        publicId,
        status: { $in: ['active', 'orphaned'] },
      })
      .exec();
    if (existingByPublicId) {
      return { asset: existingByPublicId, created: false };
    }

    const legacyHash = createHash('sha256')
      .update(`legacy-cloudinary:${ownerOid.toString()}:${publicId}`)
      .digest('hex');

    const existingByHash = await this.assetModel
      .findOne({
        ownerId: ownerOid,
        sha256: legacyHash,
        resourceType: 'image',
        status: { $in: ['active', 'orphaned'] },
      })
      .exec();
    if (existingByHash) {
      return { asset: existingByHash, created: false };
    }

    const mimeType = inferMimeFromUrlOrPublicId(publicId, secureUrl);
    const created = await this.assetModel.create({
      ownerId: ownerOid,
      provider: 'cloudinary',
      publicId,
      secureUrl: secureUrl || `https://res.cloudinary.com/legacy/image/upload/${publicId}`,
      resourceType: 'image',
      format: inferFormatFromMime(mimeType),
      mimeType,
      fileSize: 1,
      width: null,
      height: null,
      sha256: legacyHash,
      refCount: 1,
      status: 'active',
      lastReferencedAt: new Date(),
      orphanedAt: null,
      deletionAttempts: 0,
      lastError: null,
    });
    return { asset: created, created: true };
  }

  private async findReusableByHash(
    ownerOid: Types.ObjectId,
    sha256: string,
    session?: ClientSession,
  ): Promise<AssetDocument | null> {
    const query = this.assetModel.findOne({
      ownerId: ownerOid,
      sha256,
      resourceType: 'image',
      status: { $in: ['active', 'orphaned'] },
    });
    if (session) {
      query.session(session);
    }
    return query.exec();
  }

  private async incrementReferenceInternal(
    ownerOid: Types.ObjectId,
    assetOid: Types.ObjectId,
    delta: number,
    session?: ClientSession,
  ): Promise<AssetDocument> {
    const now = new Date();
    const updated = await this.assetModel
      .findOneAndUpdate(
        {
          _id: assetOid,
          ownerId: ownerOid,
          status: { $in: ['active', 'orphaned'] },
        },
        {
          $inc: { refCount: delta },
          $set: {
            status: 'active',
            orphanedAt: null,
            lastReferencedAt: now,
          },
        },
        { new: true, ...(session ? { session } : {}) },
      )
      .exec();

    if (!updated) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Asset not found.', HttpStatus.NOT_FOUND);
    }
    return updated;
  }

  private async uploadToProvider(
    ownerId: string,
    file: ReturnType<typeof validateAndHashAssetFile>,
    context: AssetUploadContext,
  ): Promise<UploadedAvatarAsset> {
    const input = {
      buffer: file.buffer,
      mimeType: file.mimeType,
      fileName: file.safeFileName,
      userId: ownerId,
    };
    if (context === 'avatar') {
      return this.mediaStorage.uploadAvatar(input);
    }
    if (context === 'cover') {
      return this.mediaStorage.uploadCover(input);
    }
    if (this.mediaStorage.uploadAsset) {
      return this.mediaStorage.uploadAsset(input);
    }
    return this.mediaStorage.uploadCover(input);
  }

  private async safeDeleteFromProvider(publicId: string): Promise<void> {
    try {
      await this.mediaStorage.deleteAsset(publicId);
    } catch (error: unknown) {
      const errorName = error instanceof Error ? error.name : 'MediaDeleteError';
      this.logger.warn(`Could not clean up Cloudinary asset (${errorName}).`);
    }
  }
}
