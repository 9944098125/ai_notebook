import { HttpStatus, Inject, Injectable, Logger, Optional, forwardRef } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { type ClientSession, type Connection, type Model, type SortOrder, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { MEDIA_STORAGE, type MediaStorage } from '../../integrations/cloudinary/cloudinary.service';
import { AssetsService } from '../assets/assets.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PagesService } from '../pages/pages.service';
import { SearchIndexingService } from '../search/search-indexing.service';
import { Topic } from '../topics/schemas/topic.schema';
import { validateAvatarFile } from '../users/utils/avatar-validation.util';
import {
  type CreateNotebookDto,
  type ListNotebooksQueryDto,
  type NotebookDto,
  type NotebookSummaryDto,
  type PaginatedNotebooksDto,
  type ReorderNotebooksDto,
  type TopicLookupInfo,
  toNotebookDto,
  type UpdateNotebookDto,
} from './dto/notebooks.dto';
import { DEFAULT_NOTEBOOK_PAGE_LIMIT, type NotebookSortOption } from './notebooks.constants';
import { Notebook, type NotebookDocument } from './schemas/notebook.schema';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

function resolveSort(sort: NotebookSortOption = 'updated_desc'): Record<string, SortOrder> {
  switch (sort) {
    case 'created_desc':
      return { createdAt: -1, _id: -1 };
    case 'opened_desc':
      return { lastOpenedAt: -1, updatedAt: -1, _id: -1 };
    case 'title_asc':
      return { title: 1, _id: 1 };
    case 'custom':
      return { sortOrder: 1, _id: 1 };
    case 'updated_desc':
    default:
      return { updatedAt: -1, _id: -1 };
  }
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

@Injectable()
export class NotebooksService {
  private readonly logger = new Logger(NotebooksService.name);

  constructor(
    @InjectModel(Notebook.name) private readonly notebookModel: Model<Notebook>,
    @InjectModel(Topic.name) private readonly topicModel: Model<Topic>,
    @Inject(MEDIA_STORAGE) private readonly mediaStorage: MediaStorage,
    @InjectConnection() private readonly connection: Connection,
    @Inject(forwardRef(() => PagesService)) private readonly pagesService: PagesService,
    @Optional()
    @Inject(forwardRef(() => AssetsService))
    private readonly assetsService?: AssetsService,
    @Optional()
    @Inject(forwardRef(() => SearchIndexingService))
    private readonly searchIndexingService?: SearchIndexingService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  async create(ownerId: string, dto: CreateNotebookDto): Promise<NotebookDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const title = dto.title.trim();
    if (!title) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Notebook title cannot be empty.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const topicOid = await this.resolveValidatedActiveTopicId(ownerOid, dto.topicId);

    const lastNotebook = await this.notebookModel
      .findOne({ ownerId: ownerOid })
      .sort({ sortOrder: -1 })
      .select('sortOrder')
      .lean()
      .exec();
    const nextSortOrder = (lastNotebook?.sortOrder ?? -1) + 1;

    const created = await this.createNotebookWithInitialPage(ownerOid, {
      ownerId: ownerOid,
      topicId: topicOid,
      title,
      description: dto.description?.trim() ?? '',
      subtitle: dto.subtitle?.trim() ?? '',
      coverType: dto.coverType === 'image' ? 'gradient' : (dto.coverType ?? 'gradient'),
      coverColor: dto.coverColor ?? 'sage',
      coverGradient: dto.coverGradient ?? 'forest',
      coverPattern: dto.coverPattern ?? 'dots',
      coverIcon: dto.coverIcon ?? 'book',
      coverImageUrl: null,
      coverImagePublicId: null,
      isFavorite: false,
      sortOrder: nextSortOrder,
      lastOpenedAt: null,
      ...(dto.defaultHeader
        ? {
            defaultHeader: {
              enabled: dto.defaultHeader.enabled,
              text: dto.defaultHeader.text.trim(),
              align: dto.defaultHeader.align,
            },
          }
        : {}),
      ...(dto.defaultFooter
        ? {
            defaultFooter: {
              enabled: dto.defaultFooter.enabled,
              text: dto.defaultFooter.text.trim(),
              align: dto.defaultFooter.align,
            },
          }
        : {}),
    });

    const topicMap = await this.buildTopicLookupMap(ownerOid, [created]);
    await this.searchIndexingService?.syncNotebook(created._id.toString());
    await this.searchIndexingService?.syncPagesForNotebook(created._id.toString());
    await this.notificationsService?.createSafe({
      ownerId,
      category: 'workspace',
      type: 'notebook_created',
      title: `Notebook created: ${created.title}`,
      message: `Your notebook "${created.title}" has been created.`,
      href: `/notebooks/${created._id.toString()}`,
      dedupeKey: `notebook_created:${created._id.toString()}`,
    });
    return toNotebookDto(created, topicMap);
  }

  /**
   * Atomically creates a notebook together with an uploaded Cloudinary cover image.
   * Validates title, topic ownership/active state, and image magic bytes before
   * uploading; cleans up the Cloudinary asset if database persistence fails.
   */
  async createWithCover(
    ownerId: string,
    dto: CreateNotebookDto,
    file: Express.Multer.File | undefined,
  ): Promise<NotebookDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const title = dto.title.trim();
    if (!title) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Notebook title cannot be empty.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const validatedFile = validateAvatarFile(file);
    const topicOid = await this.resolveValidatedActiveTopicId(ownerOid, dto.topicId);

    const lastNotebook = await this.notebookModel
      .findOne({ ownerId: ownerOid })
      .sort({ sortOrder: -1 })
      .select('sortOrder')
      .lean()
      .exec();
    const nextSortOrder = (lastNotebook?.sortOrder ?? -1) + 1;

    if (this.assetsService) {
      const uploaded = await this.assetsService.uploadForOwner(ownerId, file, {
        context: 'cover',
        initialRefCount: 1,
      });

      try {
        const created = await this.createNotebookWithInitialPage(ownerOid, {
          ownerId: ownerOid,
          topicId: topicOid,
          title,
          description: dto.description?.trim() ?? '',
          subtitle: dto.subtitle?.trim() ?? '',
          coverType: 'image',
          coverColor: dto.coverColor ?? 'sage',
          coverGradient: dto.coverGradient ?? 'forest',
          coverPattern: dto.coverPattern ?? 'dots',
          coverIcon: dto.coverIcon ?? 'book',
          coverImageUrl: uploaded.asset.secureUrl,
          coverImagePublicId: uploaded.asset.publicId,
          coverAssetId: uploaded.asset._id,
          isFavorite: false,
          sortOrder: nextSortOrder,
          lastOpenedAt: null,
        });

        const topicMap = await this.buildTopicLookupMap(ownerOid, [created]);
        return toNotebookDto(created, topicMap);
      } catch (error) {
        await this.assetsService
          .removeReference(ownerOid, uploaded.asset._id)
          .catch(() => undefined);
        throw error;
      }
    }

    const uploaded = await this.mediaStorage.uploadCover({
      buffer: validatedFile.buffer,
      mimeType: validatedFile.mimetype,
      fileName: validatedFile.originalname || 'cover',
      userId: ownerId,
    });

    try {
      const created = await this.createNotebookWithInitialPage(ownerOid, {
        ownerId: ownerOid,
        topicId: topicOid,
        title,
        description: dto.description?.trim() ?? '',
        subtitle: dto.subtitle?.trim() ?? '',
        coverType: 'image',
        coverColor: dto.coverColor ?? 'sage',
        coverGradient: dto.coverGradient ?? 'forest',
        coverPattern: dto.coverPattern ?? 'dots',
        coverIcon: dto.coverIcon ?? 'book',
        coverImageUrl: uploaded.secureUrl,
        coverImagePublicId: uploaded.publicId,
        isFavorite: false,
        sortOrder: nextSortOrder,
        lastOpenedAt: null,
      });

      const topicMap = await this.buildTopicLookupMap(ownerOid, [created]);
      await this.searchIndexingService?.syncNotebook(created._id.toString());
      await this.searchIndexingService?.syncPagesForNotebook(created._id.toString());
      return toNotebookDto(created, topicMap);
    } catch (error) {
      await this.safeDeleteAsset(uploaded.publicId);
      throw error;
    }
  }

  async list(ownerId: string, query: ListNotebooksQueryDto): Promise<PaginatedNotebooksDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_NOTEBOOK_PAGE_LIMIT;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = { ownerId: ownerOid };

    if (query.independent) {
      filter.topicId = null;
    } else if (query.topicId) {
      const topicOid = toObjectId(query.topicId, 'topicId');
      filter.topicId = topicOid;
    }

    if (query.isFavorite !== undefined) {
      filter.isFavorite = query.isFavorite;
    }

    // By default hide notebooks belonging to archived topics unless explicitly requested.
    if (!query.includeArchivedTopics && !query.independent && !query.topicId) {
      const archivedTopicIds = await this.getArchivedTopicIds(ownerOid);
      if (archivedTopicIds.length > 0) {
        filter.topicId = { $nin: archivedTopicIds };
      }
    }

    if (query.search?.trim()) {
      const pattern = new RegExp(escapeRegex(query.search.trim()), 'i');
      filter.$or = [{ title: pattern }, { subtitle: pattern }, { description: pattern }];
    }

    const sortSpec = resolveSort(query.sort);
    const [items, totalItems] = await Promise.all([
      this.notebookModel.find(filter).sort(sortSpec).skip(skip).limit(limit).exec(),
      this.notebookModel.countDocuments(filter).exec(),
    ]);

    const topicMap = await this.buildTopicLookupMap(ownerOid, items);
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));

    return {
      items: items.map((doc) => toNotebookDto(doc, topicMap)),
      meta: {
        page,
        limit,
        totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  async getSummary(ownerId: string): Promise<NotebookSummaryDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const archivedTopicIds = await this.getArchivedTopicIds(ownerOid);
    const activeFilter: Record<string, unknown> =
      archivedTopicIds.length > 0
        ? { ownerId: ownerOid, topicId: { $nin: archivedTopicIds } }
        : { ownerId: ownerOid };

    const [totalNotebooks, independentCount, favoriteCount, recentlyOpened] = await Promise.all([
      this.notebookModel.countDocuments(activeFilter).exec(),
      this.notebookModel.countDocuments({ ownerId: ownerOid, topicId: null }).exec(),
      this.notebookModel.countDocuments({ ...activeFilter, isFavorite: true }).exec(),
      this.notebookModel
        .find({ ...activeFilter, lastOpenedAt: { $ne: null } })
        .sort({ lastOpenedAt: -1, _id: -1 })
        .limit(5)
        .exec(),
    ]);

    const topicMap = await this.buildTopicLookupMap(ownerOid, recentlyOpened);

    return {
      totalNotebooks,
      independentCount,
      favoriteCount,
      recentlyOpened: recentlyOpened.map((doc) => toNotebookDto(doc, topicMap)),
    };
  }

  async findById(ownerId: string, notebookId: string, touchOpened = true): Promise<NotebookDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const notebookOid = toObjectId(notebookId, 'notebookId');

    const doc = touchOpened
      ? await this.notebookModel
          .findOneAndUpdate(
            { _id: notebookOid, ownerId: ownerOid },
            { $set: { lastOpenedAt: new Date() } },
            { new: true },
          )
          .exec()
      : await this.notebookModel.findOne({ _id: notebookOid, ownerId: ownerOid }).exec();

    if (!doc) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Notebook not found.', HttpStatus.NOT_FOUND);
    }

    const topicMap = await this.buildTopicLookupMap(ownerOid, [doc]);
    return toNotebookDto(doc, topicMap);
  }

  async update(ownerId: string, notebookId: string, dto: UpdateNotebookDto): Promise<NotebookDto> {
    const existing = await this.findOwnedDocument(ownerId, notebookId);
    const updates: Record<string, unknown> = {};

    if (dto.title !== undefined) {
      const trimmed = dto.title.trim();
      if (!trimmed) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Notebook title cannot be empty.',
          HttpStatus.BAD_REQUEST,
        );
      }
      updates.title = trimmed;
    }

    if (dto.description !== undefined) updates.description = dto.description.trim();
    if (dto.subtitle !== undefined) updates.subtitle = dto.subtitle.trim();

    if (dto.topicId !== undefined) {
      const normalizedIncoming = dto.topicId?.trim() || null;
      const existingTopicId = existing.topicId?.toString() ?? null;
      if (normalizedIncoming !== existingTopicId) {
        updates.topicId = await this.resolveValidatedActiveTopicId(existing.ownerId, dto.topicId);
      }
    }

    if (dto.coverType !== undefined) {
      if (dto.coverType === 'image' && !existing.coverImageUrl) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Upload a cover image before selecting the image cover type.',
          HttpStatus.BAD_REQUEST,
        );
      }
      updates.coverType = dto.coverType;
    }
    if (dto.coverColor !== undefined) updates.coverColor = dto.coverColor;
    if (dto.coverGradient !== undefined) updates.coverGradient = dto.coverGradient;
    if (dto.coverPattern !== undefined) updates.coverPattern = dto.coverPattern;
    if (dto.coverIcon !== undefined) updates.coverIcon = dto.coverIcon;
    if (dto.defaultHeader !== undefined) {
      updates.defaultHeader = {
        enabled: Boolean(dto.defaultHeader.enabled),
        text: dto.defaultHeader.text.trim().slice(0, 160),
        align: dto.defaultHeader.align,
      };
    }
    if (dto.defaultFooter !== undefined) {
      updates.defaultFooter = {
        enabled: Boolean(dto.defaultFooter.enabled),
        text: dto.defaultFooter.text.trim().slice(0, 160),
        align: dto.defaultFooter.align,
      };
    }
    if (dto.coverIcon !== undefined) updates.coverIcon = dto.coverIcon;

    if (Object.keys(updates).length === 0) {
      const topicMap = await this.buildTopicLookupMap(existing.ownerId, [existing]);
      return toNotebookDto(existing, topicMap);
    }

    const updated = await this.notebookModel
      .findOneAndUpdate(
        { _id: existing._id, ownerId: existing.ownerId },
        { $set: updates },
        { new: true, runValidators: true },
      )
      .exec();

    if (!updated) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Notebook not found.', HttpStatus.NOT_FOUND);
    }

    const topicMap = await this.buildTopicLookupMap(existing.ownerId, [updated]);
    await this.searchIndexingService?.syncNotebook(updated._id.toString());
    await this.searchIndexingService?.syncPagesForNotebook(updated._id.toString());
    return toNotebookDto(updated, topicMap);
  }

  async setFavorite(
    ownerId: string,
    notebookId: string,
    isFavorite: boolean,
  ): Promise<NotebookDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const notebookOid = toObjectId(notebookId, 'notebookId');

    const updated = await this.notebookModel
      .findOneAndUpdate(
        { _id: notebookOid, ownerId: ownerOid },
        { $set: { isFavorite } },
        { new: true },
      )
      .exec();

    if (!updated) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Notebook not found.', HttpStatus.NOT_FOUND);
    }

    const topicMap = await this.buildTopicLookupMap(ownerOid, [updated]);
    return toNotebookDto(updated, topicMap);
  }

  async uploadCover(
    ownerId: string,
    notebookId: string,
    file: Express.Multer.File | undefined,
  ): Promise<NotebookDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const notebookOid = toObjectId(notebookId, 'notebookId');

    const existing = await this.notebookModel
      .findOne({ _id: notebookOid, ownerId: ownerOid })
      .select('+coverImagePublicId +coverAssetId')
      .exec();
    if (!existing) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Notebook not found.', HttpStatus.NOT_FOUND);
    }

    const previousPublicId = existing.coverImagePublicId;
    const previousAssetId = existing.coverAssetId;

    if (this.assetsService) {
      const uploaded = await this.assetsService.uploadForOwner(ownerId, file, {
        context: 'cover',
        initialRefCount: 1,
      });

      const updated = await this.notebookModel
        .findOneAndUpdate(
          { _id: notebookOid, ownerId: ownerOid },
          {
            $set: {
              coverType: 'image',
              coverImageUrl: uploaded.asset.secureUrl,
              coverImagePublicId: uploaded.asset.publicId,
              coverAssetId: uploaded.asset._id,
            },
          },
          { new: true },
        )
        .exec();

      if (!updated) {
        await this.assetsService
          .removeReference(ownerOid, uploaded.asset._id)
          .catch(() => undefined);
        throw new AppException(ApiErrorCode.NOT_FOUND, 'Notebook not found.', HttpStatus.NOT_FOUND);
      }

      if (previousAssetId && !previousAssetId.equals(uploaded.asset._id)) {
        await this.assetsService.removeReference(ownerOid, previousAssetId).catch(() => undefined);
      } else if (
        !previousAssetId &&
        previousPublicId &&
        previousPublicId !== uploaded.asset.publicId
      ) {
        await this.safeDeleteAsset(previousPublicId);
      }

      const topicMap = await this.buildTopicLookupMap(ownerOid, [updated]);
      return toNotebookDto(updated, topicMap);
    }

    const validated = validateAvatarFile(file);
    const uploaded = await this.mediaStorage.uploadCover({
      buffer: validated.buffer,
      mimeType: validated.mimetype,
      fileName: validated.originalname || 'cover',
      userId: ownerId,
    });

    const updated = await this.notebookModel
      .findOneAndUpdate(
        { _id: notebookOid, ownerId: ownerOid },
        {
          $set: {
            coverType: 'image',
            coverImageUrl: uploaded.secureUrl,
            coverImagePublicId: uploaded.publicId,
          },
        },
        { new: true },
      )
      .exec();

    if (!updated) {
      await this.safeDeleteAsset(uploaded.publicId);
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Notebook not found.', HttpStatus.NOT_FOUND);
    }

    // Delete old asset only after the replacement has persisted successfully.
    if (previousPublicId && previousPublicId !== uploaded.publicId) {
      await this.safeDeleteAsset(previousPublicId);
    }

    const topicMap = await this.buildTopicLookupMap(ownerOid, [updated]);
    return toNotebookDto(updated, topicMap);
  }

  async deleteCover(ownerId: string, notebookId: string): Promise<NotebookDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const notebookOid = toObjectId(notebookId, 'notebookId');

    const existing = await this.notebookModel
      .findOne({ _id: notebookOid, ownerId: ownerOid })
      .select('+coverImagePublicId +coverAssetId')
      .exec();
    if (!existing) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Notebook not found.', HttpStatus.NOT_FOUND);
    }

    const previousPublicId = existing.coverImagePublicId;
    const previousAssetId = existing.coverAssetId;
    const nextCoverType = existing.coverType === 'image' ? 'gradient' : existing.coverType;

    const updated = await this.notebookModel
      .findOneAndUpdate(
        { _id: notebookOid, ownerId: ownerOid },
        {
          $set: {
            coverType: nextCoverType,
            coverImageUrl: null,
            coverImagePublicId: null,
            coverAssetId: null,
          },
        },
        { new: true },
      )
      .exec();

    if (!updated) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Notebook not found.', HttpStatus.NOT_FOUND);
    }

    if (this.assetsService && previousAssetId) {
      await this.assetsService.removeReference(ownerOid, previousAssetId).catch(() => undefined);
    } else if (previousPublicId) {
      await this.safeDeleteAsset(previousPublicId);
    }

    const topicMap = await this.buildTopicLookupMap(ownerOid, [updated]);
    return toNotebookDto(updated, topicMap);
  }

  async remove(
    ownerId: string,
    notebookId: string,
  ): Promise<{ message: string; deletedId: string }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const notebookOid = toObjectId(notebookId, 'notebookId');

    let deletedPublicId: string | null | undefined = null;
    let deletedAssetId: Types.ObjectId | null | undefined = null;

    const runDelete = async (session?: ClientSession) => {
      const findOp = this.notebookModel
        .findOne({ _id: notebookOid, ownerId: ownerOid })
        .select('+coverImagePublicId +coverAssetId');
      if (session) {
        findOp.session(session);
      }
      const existing = await findOp.exec();
      if (!existing) {
        throw new AppException(ApiErrorCode.NOT_FOUND, 'Notebook not found.', HttpStatus.NOT_FOUND);
      }
      deletedPublicId = existing.coverImagePublicId;
      deletedAssetId = existing.coverAssetId;

      await this.pagesService.deleteByNotebookInSession(ownerOid, notebookOid, session);

      const deleteOp = this.notebookModel.findOneAndDelete({ _id: notebookOid, ownerId: ownerOid });
      if (session) {
        deleteOp.session(session);
      }
      await deleteOp.exec();
    };

    const session = await this.connection.startSession().catch(() => null);
    if (session) {
      try {
        await session.withTransaction(async () => {
          await runDelete(session);
        });
      } catch (error: unknown) {
        if (error instanceof AppException) {
          throw error;
        }
        if (isTransactionUnsupportedError(error)) {
          await runDelete();
        } else {
          throw error;
        }
      } finally {
        await session.endSession();
      }
    } else {
      await runDelete();
    }

    if (this.assetsService && deletedAssetId) {
      await this.assetsService.removeReference(ownerOid, deletedAssetId).catch(() => undefined);
    } else if (deletedPublicId) {
      await this.safeDeleteAsset(deletedPublicId);
    }

    await this.searchIndexingService?.deleteNotebookProjection(
      ownerOid.toString(),
      notebookOid.toString(),
    );

    return {
      message: 'Notebook and associated pages permanently deleted.',
      deletedId: notebookOid.toString(),
    };
  }

  private async createNotebookWithInitialPage(
    ownerOid: Types.ObjectId,
    payload: Record<string, unknown>,
  ): Promise<NotebookDocument> {
    const runAtomic = async (session?: ClientSession): Promise<NotebookDocument> => {
      if (session) {
        const [created] = await this.notebookModel.create([payload], { session });
        if (!created) {
          throw new AppException(
            ApiErrorCode.INTERNAL_ERROR,
            'Could not create notebook.',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
        await this.pagesService.createInitialPageInSession(ownerOid, created._id, session);
        return created;
      }

      const created = await this.notebookModel.create(payload);
      try {
        await this.pagesService.createInitialPageInSession(ownerOid, created._id);
        return created;
      } catch (error) {
        // Compensate on standalone MongoDB when initial page creation fails.
        await this.notebookModel
          .findOneAndDelete({ _id: created._id, ownerId: ownerOid })
          .exec()
          .catch(() => undefined);
        throw error;
      }
    };

    const session = await this.connection.startSession().catch(() => null);
    if (session) {
      try {
        let createdDoc: NotebookDocument | null = null;
        await session.withTransaction(async () => {
          createdDoc = await runAtomic(session);
        });
        if (!createdDoc) {
          throw new AppException(
            ApiErrorCode.INTERNAL_ERROR,
            'Could not create notebook.',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
        return createdDoc;
      } catch (error: unknown) {
        if (isTransactionUnsupportedError(error)) {
          return runAtomic();
        }
        throw error;
      } finally {
        await session.endSession();
      }
    }

    return runAtomic();
  }

  async reorder(
    ownerId: string,
    dto: ReorderNotebooksDto,
  ): Promise<{ message: string; updatedCount: number }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const uniqueIds = new Set(dto.notebookIds);

    if (uniqueIds.size !== dto.notebookIds.length) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Duplicate notebook IDs are not permitted when reordering.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const objectIds = dto.notebookIds.map((id) => toObjectId(id, 'notebookId'));

    const owned = await this.notebookModel
      .find({ _id: { $in: objectIds }, ownerId: ownerOid })
      .select('_id')
      .lean()
      .exec();

    if (owned.length !== objectIds.length) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'One or more notebooks could not be found.',
        HttpStatus.NOT_FOUND,
      );
    }

    const operations = objectIds.map((id, index) => ({
      updateOne: {
        filter: { _id: id, ownerId: ownerOid },
        update: { $set: { sortOrder: index } },
      },
    }));

    const result = await this.notebookModel.bulkWrite(operations);
    return {
      message: 'Notebooks reordered successfully.',
      updatedCount: result.modifiedCount ?? objectIds.length,
    };
  }

  /**
   * Used exclusively by topic deletion cascade. Deletes only notebooks owned by
   * `ownerOid` associated with `topicOid`, returning cover public IDs for safe
   * post-commit Cloudinary cleanup.
   */
  async deleteByTopicInSession(
    ownerOid: Types.ObjectId,
    topicOid: Types.ObjectId,
    session?: ClientSession,
  ): Promise<string[]> {
    const query = this.notebookModel
      .find({ ownerId: ownerOid, topicId: topicOid })
      .select('+coverImagePublicId +coverAssetId')
      .lean();
    if (session) {
      query.session(session);
    }
    const associated = await query.exec();
    const notebookOids = associated.map((nb) => nb._id);

    if (notebookOids.length > 0) {
      await this.pagesService.deleteByNotebooksInSession(ownerOid, notebookOids, session);
    }

    const deleteOp = this.notebookModel.deleteMany({ ownerId: ownerOid, topicId: topicOid });
    if (session) {
      deleteOp.session(session);
    }
    await deleteOp.exec();

    const legacyPublicIds: string[] = [];
    for (const nb of associated) {
      if (this.assetsService && nb.coverAssetId) {
        await this.assetsService
          .removeReference(ownerOid, nb.coverAssetId, session)
          .catch(() => undefined);
      } else if (typeof nb.coverImagePublicId === 'string' && nb.coverImagePublicId.trim()) {
        legacyPublicIds.push(nb.coverImagePublicId);
      }
    }

    return legacyPublicIds;
  }

  async cleanupAssets(publicIds: string[]): Promise<void> {
    for (const id of publicIds) {
      await this.safeDeleteAsset(id);
    }
  }

  private async resolveValidatedActiveTopicId(
    ownerOid: Types.ObjectId,
    topicId: string | null | undefined,
  ): Promise<Types.ObjectId | null> {
    if (!topicId || !topicId.trim()) {
      return null;
    }

    const topicOid = toObjectId(topicId.trim(), 'topicId');
    const topic = await this.topicModel
      .findOne({ _id: topicOid, ownerId: ownerOid })
      .select('isArchived')
      .lean()
      .exec();

    if (!topic) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Topic not found.', HttpStatus.NOT_FOUND);
    }
    if (topic.isArchived) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Cannot associate a notebook with an archived topic.',
        HttpStatus.BAD_REQUEST,
      );
    }

    return topicOid;
  }

  private async getArchivedTopicIds(ownerOid: Types.ObjectId): Promise<Types.ObjectId[]> {
    const docs = await this.topicModel
      .find({ ownerId: ownerOid, isArchived: true })
      .select('_id')
      .lean()
      .exec();
    return docs.map((d) => d._id);
  }

  private async buildTopicLookupMap(
    ownerOid: Types.ObjectId,
    notebooks: NotebookDocument[],
  ): Promise<Map<string, TopicLookupInfo>> {
    const topicIds = Array.from(
      new Set(
        notebooks
          .map((doc) => doc.topicId?.toString())
          .filter((id): id is string => typeof id === 'string'),
      ),
    ).map((id) => new Types.ObjectId(id));

    const map = new Map<string, TopicLookupInfo>();
    if (topicIds.length === 0) {
      return map;
    }

    const topics = await this.topicModel
      .find({ _id: { $in: topicIds }, ownerId: ownerOid })
      .select('title isArchived')
      .lean()
      .exec();

    for (const topic of topics) {
      map.set(topic._id.toString(), {
        title: topic.title,
        isArchived: Boolean(topic.isArchived),
      });
    }
    return map;
  }

  private async findOwnedDocument(ownerId: string, notebookId: string): Promise<NotebookDocument> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const notebookOid = toObjectId(notebookId, 'notebookId');

    const doc = await this.notebookModel.findOne({ _id: notebookOid, ownerId: ownerOid }).exec();
    if (!doc) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Notebook not found.', HttpStatus.NOT_FOUND);
    }
    return doc;
  }

  private async safeDeleteAsset(publicId: string): Promise<void> {
    try {
      await this.mediaStorage.deleteAsset(publicId);
    } catch (error: unknown) {
      const errorName = error instanceof Error ? error.name : 'MediaDeleteError';
      this.logger.warn(`Could not remove notebook cover asset (${errorName}).`);
    }
  }
}
