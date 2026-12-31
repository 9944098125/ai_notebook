import { createHash } from 'node:crypto';
import { HttpStatus, Inject, Injectable, Logger, Optional, forwardRef } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { type ClientSession, type Connection, type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { AssetsService } from '../assets/assets.service';
import { Notebook } from '../notebooks/schemas/notebook.schema';
import {
  type PageObjectSnapshotRecord,
  PageObjectsService,
} from '../page-objects/page-objects.service';
import { SearchIndexingService } from '../search/search-indexing.service';
import {
  type CreatePageCheckpointDto,
  type ListPageVersionsQueryDto,
  type PageVersionDto,
  type PageVersionListResponseDto,
  type PageVersionSummaryDto,
  type RestorePageVersionDto,
  type RestorePageVersionResponseDto,
  toPageVersionDto,
  toPageVersionSummaryDto,
} from './dto/page-versions.dto';
import { toPageDto } from './dto/pages.dto';
import { extractEmbeddedAssetIds, validatePageDocument } from './page-document.validator';
import type { PageStructuredDocument } from './page-templates';
import { PAGE_CANONICAL_UNIT, PAGE_DOCUMENT_VERSION } from './pages.constants';
import {
  MAX_AUTO_VERSIONS_PER_PAGE,
  PAGE_VERSION_AUTO_INTERVAL_MS,
  PAGE_VERSIONS_DEFAULT_LIMIT,
  PAGE_VERSIONS_MAX_LIMIT,
  type PageVersionReason,
} from './page-versions.constants';
import { NotebookPage, type NotebookPageDocument } from './schemas/notebook-page.schema';
import {
  PageVersion,
  type PageVersionDocument,
  type PageVersionSettings,
} from './schemas/page-version.schema';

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

function isTransactionUnsupportedError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const record = error as { code?: unknown; message?: unknown };
  const message = typeof record.message === 'string' ? record.message : '';
  return (
    record.code === 20 ||
    message.includes('Transaction numbers are only allowed') ||
    message.includes('does not support transactions')
  );
}

function canonicalStringify(value: unknown, seen = new WeakSet<object>()): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }
  if (value instanceof Types.ObjectId) {
    return JSON.stringify(value.toString());
  }
  if (seen.has(value)) {
    return 'null';
  }
  seen.add(value);
  const maybeDoc = value as { toObject?: () => unknown };
  const normalized = typeof maybeDoc.toObject === 'function' ? maybeDoc.toObject() : value;
  if (normalized === null || typeof normalized !== 'object') {
    return JSON.stringify(normalized);
  }
  if (Array.isArray(normalized)) {
    return `[${normalized.map((item) => canonicalStringify(item, seen)).join(',')}]`;
  }
  const rec = normalized as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  return `{${keys
    .filter((k) => rec[k] !== undefined && !k.startsWith('$'))
    .map((k) => `${JSON.stringify(k)}:${canonicalStringify(rec[k], seen)}`)
    .join(',')}}`;
}

function toPlainHeaderFooter(
  raw: PageVersionSettings['headerOverride'] | undefined,
): PageVersionSettings['headerOverride'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const maybeDoc = raw as unknown as { toObject?: () => unknown };
  const plain =
    typeof maybeDoc.toObject === 'function'
      ? (maybeDoc.toObject() as PageVersionSettings['headerOverride'])
      : raw;
  if (!plain || typeof plain !== 'object') return undefined;
  return {
    mode: plain.mode,
    text: plain.text ?? '',
    align: plain.align ?? 'left',
  };
}

export function extractPageSettingsSnapshot(page: NotebookPageDocument): PageVersionSettings {
  const headerOverride = toPlainHeaderFooter(page.headerOverride);
  const footerOverride = toPlainHeaderFooter(page.footerOverride);
  return {
    title: page.title,
    width: page.width,
    height: page.height,
    unit: PAGE_CANONICAL_UNIT,
    orientation: page.orientation,
    backgroundType: page.backgroundType,
    backgroundColor: page.backgroundColor,
    showPageNumber: Boolean(page.showPageNumber),
    ...(headerOverride ? { headerOverride } : {}),
    ...(footerOverride ? { footerOverride } : {}),
  };
}

export function computePageSnapshotHash(
  document: unknown,
  documentVersion: number,
  settings: PageVersionSettings,
  objectsSnapshot: readonly PageObjectSnapshotRecord[] = [],
): string {
  const payload = canonicalStringify({
    document,
    documentVersion,
    settings,
    objectsSnapshot,
  });
  return createHash('sha256').update(payload).digest('hex');
}

function cloneDocument(doc: unknown): PageStructuredDocument {
  return JSON.parse(JSON.stringify(doc)) as PageStructuredDocument;
}

@Injectable()
export class PageVersionsService {
  private readonly logger = new Logger(PageVersionsService.name);

  constructor(
    @InjectModel(PageVersion.name) private readonly versionModel: Model<PageVersion>,
    @InjectModel(NotebookPage.name) private readonly pageModel: Model<NotebookPage>,
    @InjectModel(Notebook.name) private readonly notebookModel: Model<Notebook>,
    @InjectConnection() private readonly connection: Connection,
    @Optional() private readonly assetsService?: AssetsService,
    @Optional() private readonly pageObjectsService?: PageObjectsService,
    @Optional()
    @Inject(forwardRef(() => SearchIndexingService))
    private readonly searchIndexingService?: SearchIndexingService,
  ) {}

  async listVersions(
    ownerId: string,
    notebookId: string,
    pageId: string,
    query: ListPageVersionsQueryDto,
  ): Promise<PageVersionListResponseDto> {
    const { ownerOid, notebookOid, pageOid } = await this.assertOwnedPage(
      ownerId,
      notebookId,
      pageId,
    );

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(
      PAGE_VERSIONS_MAX_LIMIT,
      Math.max(1, query.limit ?? PAGE_VERSIONS_DEFAULT_LIMIT),
    );
    const skip = (page - 1) * limit;

    const filter = { ownerId: ownerOid, notebookId: notebookOid, pageId: pageOid };
    const [items, total] = await Promise.all([
      // Exclude full `document` JSON payload when listing metadata.
      this.versionModel
        .find(filter)
        .select('-document')
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      this.versionModel.countDocuments(filter).exec(),
    ]);

    return {
      items: items.map(toPageVersionSummaryDto),
      total,
      page,
      limit,
      hasMore: skip + items.length < total,
    };
  }

  async getVersion(
    ownerId: string,
    notebookId: string,
    pageId: string,
    versionId: string,
  ): Promise<PageVersionDto> {
    const { ownerOid, notebookOid, pageOid } = await this.assertOwnedPage(
      ownerId,
      notebookId,
      pageId,
    );
    const versionOid = toObjectId(versionId, 'versionId');

    const version = await this.versionModel
      .findOne({ _id: versionOid, ownerId: ownerOid, notebookId: notebookOid, pageId: pageOid })
      .exec();
    if (!version) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Version not found.', HttpStatus.NOT_FOUND);
    }

    return toPageVersionDto(version);
  }

  /**
   * Captures a named checkpoint of the current persisted page state.
   * Rejects empty/oversized labels (via DTO) and prevents duplicate identical named checkpoints
   * at the same revision with the same label.
   */
  async createCheckpoint(
    ownerId: string,
    notebookId: string,
    pageId: string,
    dto: CreatePageCheckpointDto,
  ): Promise<PageVersionSummaryDto> {
    const { ownerOid, notebookOid, page } = await this.assertOwnedPage(ownerId, notebookId, pageId);
    const label = dto.label.trim();
    if (!label) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Checkpoint label cannot be empty.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const validatedDoc = validatePageDocument(page.document);
    const docVersion =
      typeof validatedDoc.version === 'number'
        ? validatedDoc.version
        : (page.documentVersion ?? PAGE_DOCUMENT_VERSION);
    const sourceRevision = page.revision ?? 1;
    const settings = extractPageSettingsSnapshot(page);
    const objectsSnapshot = this.pageObjectsService
      ? await this.pageObjectsService.snapshotForPage(ownerOid, page._id)
      : [];
    const contentHash = computePageSnapshotHash(
      validatedDoc,
      docVersion,
      settings,
      objectsSnapshot,
    );

    // Avoid duplicate named checkpoints when a user double-submits the exact same label + state.
    const existingDuplicate = await this.versionModel
      .findOne({
        ownerId: ownerOid,
        notebookId: notebookOid,
        pageId: page._id,
        snapshotType: 'named',
        sourceRevision,
        label,
        contentHash,
      })
      .select('-document')
      .exec();
    if (existingDuplicate) {
      return toPageVersionSummaryDto(existingDuplicate);
    }

    const created = await this.versionModel.create({
      ownerId: ownerOid,
      notebookId: notebookOid,
      pageId: page._id,
      sourceRevision,
      snapshotType: 'named',
      reason: 'checkpoint',
      label,
      contentHash,
      documentVersion: docVersion,
      document: cloneDocument(validatedDoc),
      settings,
      objectsSnapshot,
    });

    return toPageVersionSummaryDto(created);
  }

  /**
   * Captures an automatic snapshot after a successful server persistence operation.
   * Best-effort: deduplicates identical content, throttles ordinary `auto_edit` snapshots,
   * and prunes oldest automatic snapshots while never touching named checkpoints.
   */
  async captureAutomaticSnapshot(
    page: NotebookPageDocument,
    reason: Extract<PageVersionReason, 'auto_edit' | 'pre_restore' | 'settings_change'>,
    options?: { session?: ClientSession; excludeIds?: Types.ObjectId[]; skipPrune?: boolean },
  ): Promise<PageVersionDocument | null> {
    const validatedDoc = validatePageDocument(page.document);
    const docVersion =
      typeof validatedDoc.version === 'number'
        ? validatedDoc.version
        : (page.documentVersion ?? PAGE_DOCUMENT_VERSION);
    const sourceRevision = page.revision ?? 1;
    const settings = extractPageSettingsSnapshot(page);
    const objectsSnapshot = this.pageObjectsService
      ? await this.pageObjectsService.snapshotForPage(page.ownerId, page._id, options?.session)
      : [];
    const contentHash = computePageSnapshotHash(
      validatedDoc,
      docVersion,
      settings,
      objectsSnapshot,
    );

    const latestQuery = this.versionModel
      .findOne({ ownerId: page.ownerId, notebookId: page.notebookId, pageId: page._id })
      .sort({ createdAt: -1, _id: -1 })
      .select('contentHash createdAt snapshotType sourceRevision');
    if (options?.session) {
      latestQuery.session(options.session);
    }
    const latest = await latestQuery.lean().exec();

    // Suppress duplicate snapshots for identical document content and settings.
    if (latest && latest.contentHash === contentHash) {
      return null;
    }

    // Throttle ordinary auto_edit snapshots (always capture the first snapshot on a page).
    if (reason === 'auto_edit' && latest) {
      const latestAutoQuery = this.versionModel
        .findOne({
          ownerId: page.ownerId,
          notebookId: page.notebookId,
          pageId: page._id,
          snapshotType: 'automatic',
          reason: 'auto_edit',
        })
        .sort({ createdAt: -1, _id: -1 })
        .select('createdAt');
      if (options?.session) {
        latestAutoQuery.session(options.session);
      }
      const latestAuto = await latestAutoQuery.lean().exec();
      if (latestAuto) {
        const elapsedMs = Date.now() - new Date(latestAuto.createdAt).getTime();
        if (elapsedMs < PAGE_VERSION_AUTO_INTERVAL_MS) {
          return null;
        }
      }
    }

    const payload = {
      ownerId: page.ownerId,
      notebookId: page.notebookId,
      pageId: page._id,
      sourceRevision,
      snapshotType: 'automatic' as const,
      reason,
      label: null,
      contentHash,
      documentVersion: docVersion,
      document: cloneDocument(validatedDoc),
      settings,
      objectsSnapshot,
    };

    let created: PageVersionDocument | undefined;
    if (options?.session) {
      const [doc] = await this.versionModel.create([payload], { session: options.session });
      created = doc;
    } else {
      created = await this.versionModel.create(payload);
    }

    if (!created) return null;

    if (!options?.skipPrune) {
      await this.pruneAutomaticVersions(page.ownerId, page._id, [
        created._id,
        ...(options?.excludeIds ?? []),
      ]);
    }

    return created;
  }

  /**
   * Restores a historical version as a NEW page revision using atomic optimistic concurrency.
   * Always captures the current persisted state as a `pre_restore` snapshot before overwriting
   * (unless already deduplicated), and never silently overwrites concurrent modifications.
   */
  async restoreVersion(
    ownerId: string,
    notebookId: string,
    pageId: string,
    versionId: string,
    dto: RestorePageVersionDto,
  ): Promise<RestorePageVersionResponseDto> {
    const { ownerOid, notebookOid, pageOid } = await this.assertOwnedPage(
      ownerId,
      notebookId,
      pageId,
    );
    const versionOid = toObjectId(versionId, 'versionId');

    const expectedRevision = dto.expectedRevision;
    if (
      typeof expectedRevision !== 'number' ||
      !Number.isInteger(expectedRevision) ||
      expectedRevision < 1
    ) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'expectedRevision (positive integer) is required to restore a version safely.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const targetVersion = await this.versionModel
      .findOne({ _id: versionOid, ownerId: ownerOid, notebookId: notebookOid, pageId: pageOid })
      .exec();
    if (!targetVersion) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Version not found.', HttpStatus.NOT_FOUND);
    }

    // Re-validate stored snapshot payload so no corrupt/oversized document bypasses validation.
    const validatedRestoreDoc = validatePageDocument(targetVersion.document);
    const restoreObjects = Array.isArray(targetVersion.objectsSnapshot)
      ? targetVersion.objectsSnapshot
      : [];
    const embeddedAssetIds = Array.from(
      new Set([
        ...extractEmbeddedAssetIds(validatedRestoreDoc),
        ...restoreObjects
          .map((obj) => obj.assetId)
          .filter((id): id is string => typeof id === 'string' && id.length > 0),
      ]),
    );
    if (embeddedAssetIds.length > 0 && this.assetsService) {
      await this.assetsService.assertAssetsOwned(ownerId, embeddedAssetIds);
    }
    const restoreDocVersion =
      typeof validatedRestoreDoc.version === 'number'
        ? validatedRestoreDoc.version
        : (targetVersion.documentVersion ?? PAGE_DOCUMENT_VERSION);
    const restoreSettings = targetVersion.settings;

    const revisionFilter: Record<string, unknown> = {
      _id: pageOid,
      ownerId: ownerOid,
      notebookId: notebookOid,
      ...(expectedRevision === 1
        ? { $or: [{ revision: 1 }, { revision: { $exists: false } }] }
        : { revision: expectedRevision }),
    };

    const throwRevisionConflict = async (): Promise<never> => {
      const latest = await this.pageModel
        .findOne({ _id: pageOid, ownerId: ownerOid, notebookId: notebookOid })
        .select('revision')
        .lean()
        .exec();

      if (!latest) {
        throw new AppException(ApiErrorCode.NOT_FOUND, 'Page not found.', HttpStatus.NOT_FOUND);
      }

      throw new AppException(
        ApiErrorCode.CONFLICT,
        'This page has been updated in another tab or device. Review the conflict before restoring.',
        HttpStatus.CONFLICT,
        'Conflict',
        {
          conflictType: 'REVISION_CONFLICT',
          pageId: pageOid.toString(),
          expectedRevision,
          currentRevision: latest.revision ?? 1,
        },
      );
    };

    const executeRestore = async (
      session?: ClientSession,
    ): Promise<{ page: NotebookPageDocument; preRestoreId: Types.ObjectId | null }> => {
      const currentQuery = this.pageModel.findOne(revisionFilter);
      if (session) {
        currentQuery.session(session);
      }
      const currentPage = await currentQuery.exec();
      if (!currentPage) {
        return throwRevisionConflict();
      }

      // Preserve current persisted state prior to restoration.
      const preRestore = await this.captureAutomaticSnapshot(currentPage, 'pre_restore', {
        session,
        excludeIds: [versionOid],
        skipPrune: true,
      });
      const preRestoreId = preRestore?._id ?? null;

      const updated = await this.pageModel
        .findOneAndUpdate(
          revisionFilter,
          {
            $set: {
              document: cloneDocument(validatedRestoreDoc),
              documentVersion: restoreDocVersion,
              title: restoreSettings.title,
              width: restoreSettings.width,
              height: restoreSettings.height,
              unit: PAGE_CANONICAL_UNIT,
              orientation: restoreSettings.orientation,
              backgroundType: restoreSettings.backgroundType,
              backgroundColor: restoreSettings.backgroundColor,
              showPageNumber: Boolean(restoreSettings.showPageNumber),
              headerOverride: restoreSettings.headerOverride ?? {
                mode: 'inherit',
                text: '',
                align: 'left',
              },
              footerOverride: restoreSettings.footerOverride ?? {
                mode: 'inherit',
                text: '',
                align: 'right',
              },
              revision: expectedRevision + 1,
              canvasRevision: (currentPage.canvasRevision ?? 1) + 1,
            },
          },
          { new: true, runValidators: true, ...(session ? { session } : {}) },
        )
        .exec();

      if (!updated) {
        // Standalone compensation if a concurrent save raced between read and write.
        if (!session && preRestoreId) {
          await this.versionModel
            .deleteOne({ _id: preRestoreId, ownerId: ownerOid, pageId: pageOid })
            .exec()
            .catch(() => undefined);
        }
        return throwRevisionConflict();
      }

      if (this.pageObjectsService) {
        await this.pageObjectsService.restoreForPage(
          ownerId,
          notebookId,
          pageId,
          restoreObjects,
          session,
        );
      }

      return { page: updated, preRestoreId };
    };

    let outcome: { page: NotebookPageDocument; preRestoreId: Types.ObjectId | null } | null = null;
    const session = await this.connection.startSession().catch(() => null);
    if (session) {
      try {
        await session.withTransaction(async () => {
          outcome = await executeRestore(session);
        });
      } catch (error: unknown) {
        if (error instanceof AppException) {
          throw error;
        }
        if (isTransactionUnsupportedError(error)) {
          outcome = await executeRestore();
        } else {
          throw error;
        }
      } finally {
        await session.endSession();
      }
    } else {
      outcome = await executeRestore();
    }

    if (!outcome) {
      return throwRevisionConflict();
    }

    const { page: restoredPage, preRestoreId } = outcome;
    await this.assetsService?.recalculateReferenceCounts(ownerOid).catch(() => undefined);
    await this.searchIndexingService?.syncPage(restoredPage._id.toString());
    const excludeIds = preRestoreId ? [versionOid, preRestoreId] : [versionOid];
    await this.pruneAutomaticVersions(ownerOid, pageOid, excludeIds).catch((err: unknown) => {
      this.logger.warn(
        `Automatic version pruning failed post-restore (${err instanceof Error ? err.name : 'UnknownError'}).`,
      );
    });

    return {
      page: toPageDto(restoredPage),
      restoredFromVersionId: versionOid.toString(),
      preRestoreVersionId: preRestoreId ? preRestoreId.toString() : null,
    };
  }

  /**
   * Removes oldest automatic snapshots exceeding MAX_AUTO_VERSIONS_PER_PAGE.
   * Never deletes named checkpoints (`snapshotType === 'named'`) or protected IDs.
   */
  async pruneAutomaticVersions(
    ownerOid: Types.ObjectId,
    pageOid: Types.ObjectId,
    excludeIds: Types.ObjectId[] = [],
  ): Promise<number> {
    const autoDocs = await this.versionModel
      .find({ ownerId: ownerOid, pageId: pageOid, snapshotType: 'automatic' })
      .sort({ createdAt: -1, _id: -1 })
      .select('_id')
      .lean()
      .exec();

    if (autoDocs.length <= MAX_AUTO_VERSIONS_PER_PAGE) {
      return 0;
    }

    const protectedSet = new Set(excludeIds.map((id) => id.toString()));
    const excessIds = autoDocs
      .slice(MAX_AUTO_VERSIONS_PER_PAGE)
      .map((d) => d._id)
      .filter((id) => !protectedSet.has(id.toString()));

    if (excessIds.length === 0) {
      return 0;
    }

    const result = await this.versionModel
      .deleteMany({
        _id: { $in: excessIds },
        ownerId: ownerOid,
        pageId: pageOid,
        snapshotType: 'automatic',
      })
      .exec();
    return result.deletedCount ?? 0;
  }

  async deleteByPageInSession(
    ownerOid: Types.ObjectId,
    notebookOid: Types.ObjectId,
    pageOid: Types.ObjectId,
    session?: ClientSession,
  ): Promise<void> {
    const op = this.versionModel.deleteMany({
      ownerId: ownerOid,
      notebookId: notebookOid,
      pageId: pageOid,
    });
    if (session) {
      op.session(session);
    }
    await op.exec();
  }

  async deleteByNotebookInSession(
    ownerOid: Types.ObjectId,
    notebookOid: Types.ObjectId,
    session?: ClientSession,
  ): Promise<void> {
    const op = this.versionModel.deleteMany({ ownerId: ownerOid, notebookId: notebookOid });
    if (session) {
      op.session(session);
    }
    await op.exec();
  }

  async deleteByNotebooksInSession(
    ownerOid: Types.ObjectId,
    notebookOids: Types.ObjectId[],
    session?: ClientSession,
  ): Promise<void> {
    if (notebookOids.length === 0) return;
    const op = this.versionModel.deleteMany({
      ownerId: ownerOid,
      notebookId: { $in: notebookOids },
    });
    if (session) {
      op.session(session);
    }
    await op.exec();
  }

  private async assertOwnedPage(
    ownerId: string,
    notebookId: string,
    pageId: string,
  ): Promise<{
    ownerOid: Types.ObjectId;
    notebookOid: Types.ObjectId;
    pageOid: Types.ObjectId;
    page: NotebookPageDocument;
  }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const notebookOid = toObjectId(notebookId, 'notebookId');
    const pageOid = toObjectId(pageId, 'pageId');

    const notebookExists = await this.notebookModel
      .exists({ _id: notebookOid, ownerId: ownerOid })
      .exec();
    if (!notebookExists) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Notebook not found.', HttpStatus.NOT_FOUND);
    }

    const page = await this.pageModel
      .findOne({ _id: pageOid, ownerId: ownerOid, notebookId: notebookOid })
      .exec();
    if (!page) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Page not found.', HttpStatus.NOT_FOUND);
    }

    return { ownerOid, notebookOid, pageOid, page };
  }
}
