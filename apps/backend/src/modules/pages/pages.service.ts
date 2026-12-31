import { HttpStatus, Inject, Injectable, Logger, Optional, forwardRef } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { type ClientSession, type Connection, type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { AssetsService } from '../assets/assets.service';
import { Notebook } from '../notebooks/schemas/notebook.schema';
import { PageObjectsService } from '../page-objects/page-objects.service';
import { SearchIndexingService } from '../search/search-indexing.service';
import {
  type CreatePageDto,
  type DeletePageResponseDto,
  type NotebookPageDto,
  type NotebookPageSearchMatchDto,
  type NotebookPageSearchResponseDto,
  type NotebookPageSummaryDto,
  type PageTemplateDto,
  type ReorderPagesDto,
  type SearchNotebookPagesQueryDto,
  toPageDto,
  toPageSummaryDto,
  type UpdatePageDocumentDto,
  type UpdatePageSettingsDto,
} from './dto/pages.dto';
import { extractEmbeddedAssetIds, validatePageDocument } from './page-document.validator';
import {
  cloneTemplateDocument,
  getPageTemplateById,
  PAGE_TEMPLATES,
  type PageTemplateDefinition,
  type PageTemplateId,
} from './page-templates';
import {
  PAGE_CANONICAL_UNIT,
  PAGE_DOCUMENT_VERSION,
  PAGE_MAX_DIMENSION_MM,
  PAGE_MIN_DIMENSION_MM,
  PAGE_REORDER_TEMP_OFFSET,
  PAGE_TITLE_MAX_LENGTH,
} from './pages.constants';
import { PageVersionsService } from './page-versions.service';
import { NotebookPage, type NotebookPageDocument } from './schemas/notebook-page.schema';

const MAX_APPEND_RETRIES = 5;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractPlainTextFromDocument(doc: unknown): string {
  const parts: string[] = [];
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    if (typeof record.text === 'string') {
      parts.push(record.text);
    }
    if (record.type === 'inlineMath' || record.type === 'blockMath') {
      const attrs = record.attrs as Record<string, unknown> | undefined;
      if (attrs && typeof attrs.latex === 'string') {
        parts.push(attrs.latex);
      }
    }
    if (Array.isArray(record.content)) {
      for (const child of record.content) {
        walk(child);
      }
      if (
        record.type === 'paragraph' ||
        record.type === 'heading' ||
        record.type === 'blockquote' ||
        record.type === 'listItem' ||
        record.type === 'taskItem' ||
        record.type === 'codeBlock'
      ) {
        parts.push(' ');
      }
    }
  };
  walk(doc);
  return parts.join('').replace(/\s+/g, ' ').trim();
}

/**
 * Resets auto-generated default titles (e.g. "Page 2" -> "Page 1", "Ruled 3" -> "Ruled 2")
 * when pages are deleted or reordered, while leaving custom user titles untouched.
 */
function buildRenumberedTitlesMap(
  orderedPages: ReadonlyArray<{ _id: Types.ObjectId; title?: string; templateId?: PageTemplateId }>,
): Map<string, string> {
  const result = new Map<string, string>();
  orderedPages.forEach((page, index) => {
    const nextNumber = index + 1;
    const currentTitle = page.title?.trim();
    if (!currentTitle) return;

    const template = page.templateId ? getPageTemplateById(page.templateId) : undefined;
    const defaultPrefix = !template || template.id === 'blank' ? 'Page' : template.name;
    const defaultPattern = new RegExp(`^${escapeRegex(defaultPrefix)} \\d+$`);
    if (defaultPattern.test(currentTitle)) {
      const nextTitle = `${defaultPrefix} ${nextNumber}`.slice(0, PAGE_TITLE_MAX_LENGTH);
      if (nextTitle !== currentTitle) {
        result.set(page._id.toString(), nextTitle);
      }
      return;
    }

    if (/^Page \d+$/.test(currentTitle)) {
      const nextTitle = `Page ${nextNumber}`;
      if (nextTitle !== currentTitle) {
        result.set(page._id.toString(), nextTitle);
      }
    }
  });
  return result;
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

function roundMm(value: number): number {
  return Math.round(value * 100) / 100;
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000
  );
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

function assertValidDimension(value: number, label: string): number {
  if (!Number.isFinite(value) || value < PAGE_MIN_DIMENSION_MM || value > PAGE_MAX_DIMENSION_MM) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      `${label} must be between ${PAGE_MIN_DIMENSION_MM} mm and ${PAGE_MAX_DIMENSION_MM} mm.`,
      HttpStatus.BAD_REQUEST,
    );
  }
  return roundMm(value);
}

function buildInitialPagePayload(
  ownerOid: Types.ObjectId,
  notebookOid: Types.ObjectId,
): Record<string, unknown> {
  const blank = getPageTemplateById('blank') as PageTemplateDefinition;
  return {
    ownerId: ownerOid,
    notebookId: notebookOid,
    title: 'Page 1',
    pageNumber: 1,
    templateId: blank.id,
    documentVersion: PAGE_DOCUMENT_VERSION,
    revision: 1,
    document: cloneTemplateDocument(blank),
    width: blank.defaultWidth,
    height: blank.defaultHeight,
    unit: PAGE_CANONICAL_UNIT,
    orientation: blank.defaultOrientation,
    backgroundType: blank.defaultBackgroundType,
    backgroundColor: blank.defaultBackgroundColor,
    showPageNumber: true,
  };
}

@Injectable()
export class PagesService {
  private readonly logger = new Logger(PagesService.name);

  constructor(
    @InjectModel(NotebookPage.name) private readonly pageModel: Model<NotebookPage>,
    @InjectModel(Notebook.name) private readonly notebookModel: Model<Notebook>,
    @InjectConnection() private readonly connection: Connection,
    @Optional() private readonly pageVersionsService?: PageVersionsService,
    @Optional() private readonly assetsService?: AssetsService,
    @Optional() private readonly pageObjectsService?: PageObjectsService,
    @Optional()
    @Inject(forwardRef(() => SearchIndexingService))
    private readonly searchIndexingService?: SearchIndexingService,
  ) {}

  listTemplates(): PageTemplateDto[] {
    return PAGE_TEMPLATES.map((tpl) => ({
      ...tpl,
      defaultDocument: cloneTemplateDocument(tpl),
      preview: { ...tpl.preview },
    }));
  }

  /**
   * Used by NotebooksService during notebook creation to add the initial Blank page #1.
   */
  async createInitialPageInSession(
    ownerOid: Types.ObjectId,
    notebookOid: Types.ObjectId,
    session?: ClientSession,
  ): Promise<NotebookPageDocument> {
    const payload = buildInitialPagePayload(ownerOid, notebookOid);
    if (session) {
      const [created] = await this.pageModel.create([payload], { session });
      if (!created) {
        throw new AppException(
          ApiErrorCode.INTERNAL_ERROR,
          'Could not initialize the first page.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      return created;
    }
    return this.pageModel.create(payload);
  }

  /**
   * Idempotently ensures an existing legacy notebook without pages gets a single Blank page #1.
   * Safe under concurrent or retried requests thanks to the unique (notebookId, pageNumber) index.
   */
  async ensureInitialPage(ownerOid: Types.ObjectId, notebookOid: Types.ObjectId): Promise<void> {
    const existingCount = await this.pageModel
      .countDocuments({ ownerId: ownerOid, notebookId: notebookOid })
      .exec();
    if (existingCount > 0) {
      return;
    }
    try {
      await this.createInitialPageInSession(ownerOid, notebookOid);
    } catch (error: unknown) {
      if (isDuplicateKeyError(error)) {
        // Concurrent request already initialized page 1 — safe idempotent no-op.
        return;
      }
      throw error;
    }
  }

  async listPages(ownerId: string, notebookId: string): Promise<NotebookPageSummaryDto[]> {
    const { ownerOid, notebookOid } = await this.assertOwnedNotebook(ownerId, notebookId);
    await this.ensureInitialPage(ownerOid, notebookOid);

    // Explicitly exclude full `document` JSON payload from list responses.
    const pages = await this.pageModel
      .find({ ownerId: ownerOid, notebookId: notebookOid })
      .select('-document')
      .sort({ pageNumber: 1, _id: 1 })
      .exec();

    return pages.map(toPageSummaryDto);
  }

  async getPage(ownerId: string, notebookId: string, pageId: string): Promise<NotebookPageDto> {
    const { ownerOid, notebookOid } = await this.assertOwnedNotebook(ownerId, notebookId);
    const pageOid = toObjectId(pageId, 'pageId');

    const page = await this.pageModel
      .findOne({ _id: pageOid, ownerId: ownerOid, notebookId: notebookOid })
      .exec();
    if (!page) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Page not found.', HttpStatus.NOT_FOUND);
    }
    return toPageDto(page);
  }

  async createPage(
    ownerId: string,
    notebookId: string,
    dto: CreatePageDto,
  ): Promise<NotebookPageDto> {
    const { ownerOid, notebookOid } = await this.assertOwnedNotebook(ownerId, notebookId);
    const template = getPageTemplateById(dto.templateId);
    if (!template) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        `Unknown page template "${dto.templateId}".`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const orientation = dto.orientation ?? template.defaultOrientation;
    let width = template.defaultWidth;
    let height = template.defaultHeight;

    if (dto.width !== undefined || dto.height !== undefined) {
      width = assertValidDimension(dto.width ?? template.defaultWidth, 'width');
      height = assertValidDimension(dto.height ?? template.defaultHeight, 'height');
    } else if (orientation !== template.defaultOrientation) {
      width = template.defaultHeight;
      height = template.defaultWidth;
    }

    const backgroundType = dto.backgroundType ?? template.defaultBackgroundType;
    const backgroundColor = (dto.backgroundColor ?? template.defaultBackgroundColor).toLowerCase();
    const showPageNumber = dto.showPageNumber ?? true;

    for (let attempt = 0; attempt < MAX_APPEND_RETRIES; attempt += 1) {
      const last = await this.pageModel
        .findOne({ ownerId: ownerOid, notebookId: notebookOid })
        .sort({ pageNumber: -1 })
        .select('pageNumber')
        .lean()
        .exec();

      const nextPageNumber = (last?.pageNumber ?? 0) + 1;
      const title =
        dto.title?.trim() ||
        (template.id === 'blank' ? `Page ${nextPageNumber}` : `${template.name} ${nextPageNumber}`);

      try {
        const created = await this.pageModel.create({
          ownerId: ownerOid,
          notebookId: notebookOid,
          title: title.slice(0, PAGE_TITLE_MAX_LENGTH),
          pageNumber: nextPageNumber,
          templateId: template.id,
          documentVersion: PAGE_DOCUMENT_VERSION,
          revision: 1,
          document: cloneTemplateDocument(template),
          width,
          height,
          unit: PAGE_CANONICAL_UNIT,
          orientation,
          backgroundType,
          backgroundColor,
          showPageNumber,
        });
        await this.searchIndexingService?.syncPage(created._id.toString());
        return toPageDto(created);
      } catch (error: unknown) {
        if (isDuplicateKeyError(error) && attempt < MAX_APPEND_RETRIES - 1) {
          this.logger.warn(
            `Retrying page append due to concurrent pageNumber conflict (attempt=${attempt + 1}).`,
          );
          continue;
        }
        throw error;
      }
    }

    throw new AppException(
      ApiErrorCode.CONFLICT,
      'Could not assign a unique page number due to concurrent updates. Please try again.',
      HttpStatus.CONFLICT,
    );
  }

  async updatePageSettings(
    ownerId: string,
    notebookId: string,
    pageId: string,
    dto: UpdatePageSettingsDto,
  ): Promise<NotebookPageDto> {
    const { ownerOid, notebookOid } = await this.assertOwnedNotebook(ownerId, notebookId);
    const pageOid = toObjectId(pageId, 'pageId');

    const existing = await this.pageModel
      .findOne({ _id: pageOid, ownerId: ownerOid, notebookId: notebookOid })
      .exec();
    if (!existing) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Page not found.', HttpStatus.NOT_FOUND);
    }

    const updates: Record<string, unknown> = {};
    if (dto.title !== undefined) {
      const trimmed = dto.title.trim();
      if (!trimmed) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Page title cannot be empty.',
          HttpStatus.BAD_REQUEST,
        );
      }
      updates.title = trimmed;
    }

    if (dto.width !== undefined) {
      updates.width = assertValidDimension(dto.width, 'width');
    }
    if (dto.height !== undefined) {
      updates.height = assertValidDimension(dto.height, 'height');
    }

    if (dto.orientation !== undefined) {
      updates.orientation = dto.orientation;
      // Swap dimensions when changing orientation only if explicit dimensions weren't supplied.
      if (
        dto.orientation !== existing.orientation &&
        dto.width === undefined &&
        dto.height === undefined
      ) {
        updates.width = existing.height;
        updates.height = existing.width;
      }
    }

    if (dto.backgroundType !== undefined) {
      updates.backgroundType = dto.backgroundType;
    }
    if (dto.backgroundColor !== undefined) {
      updates.backgroundColor = dto.backgroundColor.toLowerCase();
    }
    if (dto.showPageNumber !== undefined) {
      updates.showPageNumber = dto.showPageNumber;
    }
    if (dto.headerOverride !== undefined) {
      updates.headerOverride = {
        mode: dto.headerOverride.mode,
        text: dto.headerOverride.text.trim(),
        align: dto.headerOverride.align,
      };
    }
    if (dto.footerOverride !== undefined) {
      updates.footerOverride = {
        mode: dto.footerOverride.mode,
        text: dto.footerOverride.text.trim(),
        align: dto.footerOverride.align,
      };
    }

    if (Object.keys(updates).length === 0) {
      return toPageDto(existing);
    }

    const expectedRevision = dto.expectedRevision;
    const baseFilter: Record<string, unknown> = {
      _id: pageOid,
      ownerId: ownerOid,
      notebookId: notebookOid,
    };

    const updated =
      expectedRevision !== undefined
        ? await this.pageModel
            .findOneAndUpdate(
              {
                ...baseFilter,
                ...(expectedRevision === 1
                  ? { $or: [{ revision: 1 }, { revision: { $exists: false } }] }
                  : { revision: expectedRevision }),
              },
              { $set: { ...updates, revision: expectedRevision + 1 } },
              { new: true, runValidators: true },
            )
            .exec()
        : await this.pageModel
            .findOneAndUpdate(
              baseFilter,
              // Bump revision safely even when settings change omits expectedRevision (legacy callers).
              { $set: { ...updates, revision: (existing.revision ?? 1) + 1 } },
              { new: true, runValidators: true },
            )
            .exec();

    if (!updated) {
      if (expectedRevision !== undefined) {
        const latest = await this.pageModel
          .findOne({ _id: pageOid, ownerId: ownerOid, notebookId: notebookOid })
          .select('revision')
          .lean()
          .exec();
        if (latest) {
          throw new AppException(
            ApiErrorCode.CONFLICT,
            'This page has been modified in another session. Please review the conflict.',
            HttpStatus.CONFLICT,
            'Conflict',
            {
              conflictType: 'REVISION_CONFLICT',
              pageId: pageOid.toString(),
              expectedRevision,
              currentRevision: latest.revision ?? 1,
            },
          );
        }
      }
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Page not found.', HttpStatus.NOT_FOUND);
    }

    await this.captureSnapshotBestEffort(updated, 'settings_change');
    await this.searchIndexingService?.syncPage(updated._id.toString());
    return toPageDto(updated);
  }

  /**
   * Validates and atomically persists a structured Tiptap JSON document using
   * revision-based optimistic concurrency without altering page settings.
   */
  async updatePageDocument(
    ownerId: string,
    notebookId: string,
    pageId: string,
    dto: UpdatePageDocumentDto,
  ): Promise<NotebookPageDto> {
    const { ownerOid, notebookOid } = await this.assertOwnedNotebook(ownerId, notebookId);
    const pageOid = toObjectId(pageId, 'pageId');

    const expectedRevision = dto.expectedRevision;
    if (
      typeof expectedRevision !== 'number' ||
      !Number.isInteger(expectedRevision) ||
      expectedRevision < 1
    ) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'expectedRevision (positive integer) is required to save page content safely.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const validatedDoc = validatePageDocument(dto.document);
    const embeddedAssetIds = extractEmbeddedAssetIds(validatedDoc);
    if (embeddedAssetIds.length > 0 && this.assetsService) {
      await this.assetsService.assertAssetsOwned(ownerId, embeddedAssetIds);
    }
    const version =
      typeof validatedDoc.version === 'number' ? validatedDoc.version : PAGE_DOCUMENT_VERSION;

    // Atomic conditional match treats legacy pages without a `revision` field as revision 1.
    const filter: Record<string, unknown> = {
      _id: pageOid,
      ownerId: ownerOid,
      notebookId: notebookOid,
      ...(expectedRevision === 1
        ? { $or: [{ revision: 1 }, { revision: { $exists: false } }] }
        : { revision: expectedRevision }),
    };

    const updated = await this.pageModel
      .findOneAndUpdate(
        filter,
        {
          $set: {
            document: validatedDoc,
            documentVersion: version,
            revision: expectedRevision + 1,
          },
        },
        { new: true, runValidators: true },
      )
      .exec();

    if (!updated) {
      const existing = await this.pageModel
        .findOne({ _id: pageOid, ownerId: ownerOid, notebookId: notebookOid })
        .select('revision')
        .lean()
        .exec();

      if (!existing) {
        throw new AppException(ApiErrorCode.NOT_FOUND, 'Page not found.', HttpStatus.NOT_FOUND);
      }

      throw new AppException(
        ApiErrorCode.CONFLICT,
        'This page has been updated in another tab or device. Review both versions before overwriting.',
        HttpStatus.CONFLICT,
        'Conflict',
        {
          conflictType: 'REVISION_CONFLICT',
          pageId: pageOid.toString(),
          expectedRevision,
          currentRevision: existing.revision ?? 1,
        },
      );
    }

    await this.captureSnapshotBestEffort(updated, 'auto_edit');
    await this.assetsService?.recalculateReferenceCounts(ownerOid).catch(() => undefined);
    await this.searchIndexingService?.syncPage(updated._id.toString());
    return toPageDto(updated);
  }

  async duplicatePage(
    ownerId: string,
    notebookId: string,
    pageId: string,
  ): Promise<NotebookPageDto> {
    const { ownerOid, notebookOid } = await this.assertOwnedNotebook(ownerId, notebookId);
    const pageOid = toObjectId(pageId, 'pageId');

    const source = await this.pageModel
      .findOne({ _id: pageOid, ownerId: ownerOid, notebookId: notebookOid })
      .exec();
    if (!source) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Page not found.', HttpStatus.NOT_FOUND);
    }

    const copyTitle = `${source.title} (Copy)`.slice(0, PAGE_TITLE_MAX_LENGTH);
    const clonedDoc = JSON.parse(
      JSON.stringify(source.document),
    ) as NotebookPageDocument['document'];

    for (let attempt = 0; attempt < MAX_APPEND_RETRIES; attempt += 1) {
      const last = await this.pageModel
        .findOne({ ownerId: ownerOid, notebookId: notebookOid })
        .sort({ pageNumber: -1 })
        .select('pageNumber')
        .lean()
        .exec();

      const nextPageNumber = (last?.pageNumber ?? 0) + 1;

      try {
        const created = await this.pageModel.create({
          ownerId: ownerOid,
          notebookId: notebookOid,
          title: copyTitle,
          pageNumber: nextPageNumber,
          templateId: source.templateId,
          documentVersion: source.documentVersion ?? PAGE_DOCUMENT_VERSION,
          revision: 1,
          document: clonedDoc,
          width: source.width,
          height: source.height,
          unit: PAGE_CANONICAL_UNIT,
          orientation: source.orientation,
          backgroundType: source.backgroundType,
          backgroundColor: source.backgroundColor,
          showPageNumber: source.showPageNumber,
        });
        await this.searchIndexingService?.syncPage(created._id.toString());
        return toPageDto(created);
      } catch (error: unknown) {
        if (isDuplicateKeyError(error) && attempt < MAX_APPEND_RETRIES - 1) {
          this.logger.warn(
            `Retrying page duplicate due to concurrent pageNumber conflict (attempt=${attempt + 1}).`,
          );
          continue;
        }
        throw error;
      }
    }

    throw new AppException(
      ApiErrorCode.CONFLICT,
      'Could not duplicate page due to concurrent updates. Please try again.',
      HttpStatus.CONFLICT,
    );
  }

  async deletePage(
    ownerId: string,
    notebookId: string,
    pageId: string,
  ): Promise<DeletePageResponseDto> {
    const { ownerOid, notebookOid } = await this.assertOwnedNotebook(ownerId, notebookId);
    const pageOid = toObjectId(pageId, 'pageId');

    let remainingCount = 0;

    const runDeleteAndRenumber = async (session?: ClientSession) => {
      const findQuery = this.pageModel
        .find({ ownerId: ownerOid, notebookId: notebookOid })
        .select('_id pageNumber title templateId')
        .sort({ pageNumber: 1, _id: 1 })
        .lean();
      if (session) {
        findQuery.session(session);
      }
      const pages = await findQuery.exec();
      const targetExists = pages.some((p) => p._id.equals(pageOid));
      if (!targetExists) {
        throw new AppException(ApiErrorCode.NOT_FOUND, 'Page not found.', HttpStatus.NOT_FOUND);
      }
      if (pages.length <= 1) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Cannot delete the final remaining page of a notebook.',
          HttpStatus.BAD_REQUEST,
        );
      }

      const deleteOp = this.pageModel.findOneAndDelete({
        _id: pageOid,
        ownerId: ownerOid,
        notebookId: notebookOid,
      });
      if (session) {
        deleteOp.session(session);
      }
      await deleteOp.exec();

      // Cascade delete version history & positioned objects belonging to the deleted page.
      await this.pageVersionsService?.deleteByPageInSession(
        ownerOid,
        notebookOid,
        pageOid,
        session,
      );
      await this.pageObjectsService?.deleteByPageInSession(ownerOid, pageOid, session);

      const remaining = pages.filter((p) => !p._id.equals(pageOid));
      remainingCount = remaining.length;

      // Two-phase renumber guarantees zero temporary unique-index collisions
      // and resets auto-generated page titles (e.g. "Page 2" -> "Page 1").
      const titleById = buildRenumberedTitlesMap(remaining);
      await this.applySequentialOrder(
        ownerOid,
        notebookOid,
        remaining.map((p) => p._id),
        session,
        titleById,
      );
    };

    const session = await this.connection.startSession().catch(() => null);
    if (session) {
      try {
        await session.withTransaction(async () => {
          await runDeleteAndRenumber(session);
        });
      } catch (error: unknown) {
        if (error instanceof AppException) {
          throw error;
        }
        if (isTransactionUnsupportedError(error)) {
          await runDeleteAndRenumber();
        } else {
          throw error;
        }
      } finally {
        await session.endSession();
      }
    } else {
      await runDeleteAndRenumber();
    }

    await this.searchIndexingService?.deletePageProjection(ownerOid.toString(), pageOid.toString());
    await this.searchIndexingService?.syncPagesForNotebook(notebookOid.toString());

    return {
      message: 'Page deleted and remaining pages renumbered.',
      deletedId: pageOid.toString(),
      remainingCount,
    };
  }

  async reorderPages(
    ownerId: string,
    notebookId: string,
    dto: ReorderPagesDto,
  ): Promise<NotebookPageSummaryDto[]> {
    const { ownerOid, notebookOid } = await this.assertOwnedNotebook(ownerId, notebookId);

    const uniqueIds = new Set(dto.pageIds);
    if (uniqueIds.size !== dto.pageIds.length) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Duplicate page IDs are not permitted when reordering.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const orderedOids = dto.pageIds.map((id) => toObjectId(id, 'pageId'));

    const runReorder = async (session?: ClientSession) => {
      const existingQuery = this.pageModel
        .find({ ownerId: ownerOid, notebookId: notebookOid })
        .select('_id title templateId')
        .lean();
      if (session) {
        existingQuery.session(session);
      }
      const existing = await existingQuery.exec();
      const existingById = new Map(existing.map((p) => [p._id.toString(), p]));

      for (const oid of orderedOids) {
        if (!existingById.has(oid.toString())) {
          throw new AppException(
            ApiErrorCode.NOT_FOUND,
            'One or more pages could not be found in this notebook.',
            HttpStatus.NOT_FOUND,
          );
        }
      }

      if (orderedOids.length !== existing.length) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Reorder payload must include all pages in the notebook.',
          HttpStatus.BAD_REQUEST,
        );
      }

      const orderedDocs = orderedOids
        .map((oid) => existingById.get(oid.toString()))
        .filter((doc): doc is NonNullable<typeof doc> => Boolean(doc));
      const titleById = buildRenumberedTitlesMap(orderedDocs);
      await this.applySequentialOrder(ownerOid, notebookOid, orderedOids, session, titleById);
    };

    const session = await this.connection.startSession().catch(() => null);
    if (session) {
      try {
        await session.withTransaction(async () => {
          await runReorder(session);
        });
      } catch (error: unknown) {
        if (error instanceof AppException) {
          throw error;
        }
        if (isTransactionUnsupportedError(error)) {
          await runReorder();
        } else {
          throw error;
        }
      } finally {
        await session.endSession();
      }
    } else {
      await runReorder();
    }

    const reordered = await this.pageModel
      .find({ ownerId: ownerOid, notebookId: notebookOid })
      .select('-document')
      .sort({ pageNumber: 1, _id: 1 })
      .exec();
    return reordered.map(toPageSummaryDto);
  }

  async deleteByNotebookInSession(
    ownerOid: Types.ObjectId,
    notebookOid: Types.ObjectId,
    session?: ClientSession,
  ): Promise<void> {
    await this.pageVersionsService?.deleteByNotebookInSession(ownerOid, notebookOid, session);
    await this.pageObjectsService?.deleteByNotebookInSession(ownerOid, notebookOid, session);
    const op = this.pageModel.deleteMany({ ownerId: ownerOid, notebookId: notebookOid });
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
    await this.pageVersionsService?.deleteByNotebooksInSession(ownerOid, notebookOids, session);
    await this.pageObjectsService?.deleteByNotebooksInSession(ownerOid, notebookOids, session);
    const op = this.pageModel.deleteMany({
      ownerId: ownerOid,
      notebookId: { $in: notebookOids },
    });
    if (session) {
      op.session(session);
    }
    await op.exec();
  }

  private async captureSnapshotBestEffort(
    page: NotebookPageDocument,
    reason: 'auto_edit' | 'settings_change',
  ): Promise<void> {
    if (!this.pageVersionsService) return;
    try {
      await this.pageVersionsService.captureAutomaticSnapshot(page, reason);
    } catch (error: unknown) {
      this.logger.warn(
        `Could not capture ${reason} page version snapshot (${error instanceof Error ? error.name : 'UnknownError'}).`,
      );
    }
  }

  private async applySequentialOrder(
    ownerOid: Types.ObjectId,
    notebookOid: Types.ObjectId,
    orderedOids: Types.ObjectId[],
    session?: ClientSession,
    titleById?: Map<string, string>,
  ): Promise<void> {
    if (orderedOids.length === 0) return;

    // Phase 1: move every page to a guaranteed non-colliding temporary range.
    const tempOps = orderedOids.map((id, index) => ({
      updateOne: {
        filter: { _id: id, ownerId: ownerOid, notebookId: notebookOid },
        update: { $set: { pageNumber: PAGE_REORDER_TEMP_OFFSET + index + 1 } },
      },
    }));
    await this.pageModel.bulkWrite(tempOps, session ? { session } : undefined);

    // Phase 2: assign final sequential page numbers 1..N (and reset auto-generated titles).
    const finalOps = orderedOids.map((id, index) => {
      const nextNumber = index + 1;
      const nextTitle = titleById?.get(id.toString());
      return {
        updateOne: {
          filter: { _id: id, ownerId: ownerOid, notebookId: notebookOid },
          update: {
            $set: nextTitle
              ? { pageNumber: nextNumber, title: nextTitle }
              : { pageNumber: nextNumber },
          },
        },
      };
    });
    await this.pageModel.bulkWrite(finalOps, session ? { session } : undefined);
  }

  async searchPages(
    ownerId: string,
    notebookId: string,
    query: SearchNotebookPagesQueryDto,
  ): Promise<NotebookPageSearchResponseDto> {
    const { ownerOid, notebookOid } = await this.assertOwnedNotebook(ownerId, notebookId);
    const term = query.q.trim();
    if (!term) {
      return { query: '', totalMatches: 0, matches: [] };
    }

    const caseSensitive = Boolean(query.caseSensitive);
    const pages = await this.pageModel
      .find({ ownerId: ownerOid, notebookId: notebookOid })
      .sort({ pageNumber: 1 })
      .select('_id title pageNumber document')
      .lean()
      .exec();

    const needle = caseSensitive ? term : term.toLowerCase();
    const matches: NotebookPageSearchMatchDto[] = [];
    let totalMatches = 0;

    for (const page of pages) {
      const plainText = extractPlainTextFromDocument(page.document);
      const haystack = caseSensitive ? plainText : plainText.toLowerCase();
      let count = 0;
      let firstIdx = -1;
      let cursor = 0;
      while (cursor <= haystack.length) {
        const idx = haystack.indexOf(needle, cursor);
        if (idx === -1) break;
        if (firstIdx === -1) firstIdx = idx;
        count += 1;
        cursor = idx + Math.max(1, needle.length);
      }

      const titleMatch = (caseSensitive ? page.title : page.title.toLowerCase()).includes(needle);
      if (count > 0 || titleMatch) {
        totalMatches += Math.max(count, titleMatch ? 1 : 0);
        const snippetStart = Math.max(0, (firstIdx >= 0 ? firstIdx : 0) - 40);
        const snippetEnd = Math.min(plainText.length, snippetStart + 140);
        const prefix = snippetStart > 0 ? '...' : '';
        const suffix = snippetEnd < plainText.length ? '...' : '';
        matches.push({
          pageId: page._id.toString(),
          pageNumber: page.pageNumber,
          title: page.title,
          matchCount: Math.max(count, titleMatch ? 1 : 0),
          snippet:
            plainText.length > 0
              ? `${prefix}${plainText.slice(snippetStart, snippetEnd).trim()}${suffix}`
              : page.title,
        });
      }
    }

    return {
      query: term,
      totalMatches,
      matches,
    };
  }

  private async assertOwnedNotebook(
    ownerId: string,
    notebookId: string,
  ): Promise<{ ownerOid: Types.ObjectId; notebookOid: Types.ObjectId }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const notebookOid = toObjectId(notebookId, 'notebookId');

    const exists = await this.notebookModel.exists({ _id: notebookOid, ownerId: ownerOid }).exec();
    if (!exists) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Notebook not found.', HttpStatus.NOT_FOUND);
    }
    return { ownerOid, notebookOid };
  }
}
