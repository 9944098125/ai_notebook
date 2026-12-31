import { HttpStatus, Inject, Injectable, Optional, forwardRef } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { type Connection, type Model, type SortOrder, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { NotebooksService } from '../notebooks/notebooks.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SearchIndexingService } from '../search/search-indexing.service';
import {
  type CreateTopicDto,
  type ListTopicsQueryDto,
  type PaginatedTopicsDto,
  type ReorderTopicsDto,
  toTopicDto,
  type TopicDto,
  type TopicSummaryDto,
  type UpdateTopicDto,
} from './dto/topics.dto';
import { Topic, type TopicDocument } from './schemas/topic.schema';
import {
  DEFAULT_TOPIC_PAGE_LIMIT,
  TOPIC_MAX_TAGS,
  TOPIC_TAG_MAX_LENGTH,
  type TopicSortOption,
} from './topics.constants';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeTopicTags(rawTags?: string[]): string[] {
  if (!rawTags || rawTags.length === 0) {
    return [];
  }
  const unique = new Set<string>();
  for (const tag of rawTags) {
    const cleaned = tag.trim().toLowerCase();
    if (!cleaned) continue;
    if (cleaned.length > TOPIC_TAG_MAX_LENGTH) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        `Each tag must be at most ${TOPIC_TAG_MAX_LENGTH} characters.`,
        HttpStatus.BAD_REQUEST,
      );
    }
    unique.add(cleaned);
  }
  if (unique.size > TOPIC_MAX_TAGS) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      `A topic can have at most ${TOPIC_MAX_TAGS} unique tags.`,
      HttpStatus.BAD_REQUEST,
    );
  }
  return Array.from(unique);
}

function parseDate(raw: string, fieldName: string): Date {
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      `${fieldName} must be a valid date.`,
      HttpStatus.BAD_REQUEST,
    );
  }
  return parsed;
}

function assertValidDateRange(startDate: Date, targetDate: Date | null): void {
  if (targetDate && targetDate.getTime() < startDate.getTime()) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      'Target date cannot be earlier than start date.',
      HttpStatus.BAD_REQUEST,
    );
  }
}

function resolveSort(sort: TopicSortOption = 'updated_desc'): Record<string, SortOrder> {
  switch (sort) {
    case 'created_desc':
      return { createdAt: -1, _id: -1 };
    case 'title_asc':
      return { title: 1, _id: 1 };
    case 'custom':
      return { sortOrder: 1, _id: 1 };
    case 'updated_desc':
    default:
      return { updatedAt: -1, _id: -1 };
  }
}

function toObjectId(id: string, fieldName = 'topicId'): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      `Invalid ${fieldName} format.`,
      HttpStatus.BAD_REQUEST,
    );
  }
  return new Types.ObjectId(id);
}

@Injectable()
export class TopicsService {
  constructor(
    @InjectModel(Topic.name) private readonly topicModel: Model<Topic>,
    @InjectConnection() private readonly connection: Connection,
    @Inject(forwardRef(() => NotebooksService))
    private readonly notebooksService: NotebooksService,
    @Optional()
    @Inject(forwardRef(() => SearchIndexingService))
    private readonly searchIndexingService?: SearchIndexingService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  async create(ownerId: string, dto: CreateTopicDto): Promise<TopicDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const title = dto.title.trim();
    if (!title) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Topic title cannot be empty.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const startDate = dto.startDate ? parseDate(dto.startDate, 'startDate') : new Date();
    const targetDate = dto.targetDate ? parseDate(dto.targetDate, 'targetDate') : null;
    assertValidDateRange(startDate, targetDate);

    const status = dto.status ?? 'not_started';
    const completedAt = status === 'completed' ? new Date() : null;
    const tags = normalizeTopicTags(dto.tags);

    const lastTopic = await this.topicModel
      .findOne({ ownerId: ownerOid })
      .sort({ sortOrder: -1 })
      .select('sortOrder')
      .lean()
      .exec();
    const nextSortOrder = (lastTopic?.sortOrder ?? -1) + 1;

    const created = await this.topicModel.create({
      ownerId: ownerOid,
      title,
      description: dto.description?.trim() ?? '',
      status,
      startDate,
      targetDate,
      completedAt,
      tags,
      icon: dto.icon ?? 'folder',
      color: dto.color ?? 'sage',
      isArchived: false,
      sortOrder: nextSortOrder,
    });

    await this.searchIndexingService?.syncTopic(created._id.toString());
    await this.notificationsService?.createSafe({
      ownerId,
      category: 'workspace',
      type: 'topic_created',
      title: `Topic created: ${created.title}`,
      message: `Your new topic "${created.title}" is ready for notebooks.`,
      href: `/topics/${created._id.toString()}`,
      dedupeKey: `topic_created:${created._id.toString()}`,
    });
    return toTopicDto(created);
  }

  async list(ownerId: string, query: ListTopicsQueryDto): Promise<PaginatedTopicsDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_TOPIC_PAGE_LIMIT;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      ownerId: ownerOid,
      isArchived: query.isArchived ?? false,
    };

    if (query.status) {
      filter.status = query.status;
    }

    if (query.search?.trim()) {
      const pattern = new RegExp(escapeRegex(query.search.trim()), 'i');
      filter.$or = [{ title: pattern }, { description: pattern }];
    }

    if (query.tags?.trim()) {
      const tagList = normalizeTopicTags(query.tags.split(','));
      if (tagList.length > 0) {
        filter.tags = { $all: tagList };
      }
    }

    const sortSpec = resolveSort(query.sort);
    const [items, totalItems] = await Promise.all([
      this.topicModel.find(filter).sort(sortSpec).skip(skip).limit(limit).exec(),
      this.topicModel.countDocuments(filter).exec(),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / limit));

    return {
      items: items.map(toTopicDto),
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

  async getSummary(ownerId: string): Promise<TopicSummaryDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');

    const [facetResult] = await this.topicModel
      .aggregate<{
        activeCounts: Array<{ _id: string; count: number }>;
        archivedCount: Array<{ count: number }>;
      }>([
        { $match: { ownerId: ownerOid } },
        {
          $facet: {
            activeCounts: [
              { $match: { isArchived: false } },
              { $group: { _id: '$status', count: { $sum: 1 } } },
            ],
            archivedCount: [{ $match: { isArchived: true } }, { $count: 'count' }],
          },
        },
      ])
      .exec();

    const statusCounts: Record<string, number> = {};
    for (const row of facetResult?.activeCounts ?? []) {
      statusCounts[row._id] = row.count;
    }

    const notStarted = statusCounts.not_started ?? 0;
    const inProgress = statusCounts.in_progress ?? 0;
    const completed = statusCounts.completed ?? 0;
    const archived = facetResult?.archivedCount[0]?.count ?? 0;

    const recentlyUpdated = await this.topicModel
      .find({ ownerId: ownerOid, isArchived: false })
      .sort({ updatedAt: -1, _id: -1 })
      .limit(5)
      .exec();

    return {
      totalActive: notStarted + inProgress + completed,
      notStarted,
      inProgress,
      completed,
      archived,
      recentlyUpdated: recentlyUpdated.map(toTopicDto),
    };
  }

  async findById(ownerId: string, topicId: string): Promise<TopicDto> {
    const topic = await this.findOwnedDocument(ownerId, topicId);
    return toTopicDto(topic);
  }

  async update(ownerId: string, topicId: string, dto: UpdateTopicDto): Promise<TopicDto> {
    const existing = await this.findOwnedDocument(ownerId, topicId);
    const updates: Record<string, unknown> = {};

    if (dto.title !== undefined) {
      const trimmed = dto.title.trim();
      if (!trimmed) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Topic title cannot be empty.',
          HttpStatus.BAD_REQUEST,
        );
      }
      updates.title = trimmed;
    }

    if (dto.description !== undefined) {
      updates.description = dto.description.trim();
    }

    const nextStartDate =
      dto.startDate !== undefined ? parseDate(dto.startDate, 'startDate') : existing.startDate;
    const nextTargetDate =
      dto.targetDate === null
        ? null
        : dto.targetDate !== undefined
          ? parseDate(dto.targetDate, 'targetDate')
          : existing.targetDate;

    assertValidDateRange(nextStartDate, nextTargetDate);

    if (dto.startDate !== undefined) updates.startDate = nextStartDate;
    if (dto.targetDate !== undefined) updates.targetDate = nextTargetDate;

    if (dto.status !== undefined) {
      updates.status = dto.status;
      if (dto.status === 'completed' && existing.status !== 'completed') {
        updates.completedAt = new Date();
      } else if (dto.status !== 'completed' && existing.status === 'completed') {
        updates.completedAt = null;
      }
    }

    if (dto.tags !== undefined) {
      updates.tags = normalizeTopicTags(dto.tags);
    }

    if (dto.icon !== undefined) updates.icon = dto.icon;
    if (dto.color !== undefined) updates.color = dto.color;

    if (Object.keys(updates).length === 0) {
      return toTopicDto(existing);
    }

    const updated = await this.topicModel
      .findOneAndUpdate(
        { _id: existing._id, ownerId: existing.ownerId },
        { $set: updates },
        { new: true, runValidators: true },
      )
      .exec();

    if (!updated) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Topic not found.', HttpStatus.NOT_FOUND);
    }

    await this.searchIndexingService?.syncNotebooksAndPagesForTopic(updated._id.toString());

    if (dto.status === 'completed' && existing.status !== 'completed') {
      await this.notificationsService?.createSafe({
        ownerId,
        category: 'study',
        type: 'topic_completed',
        title: 'Topic completed',
        message: `Completed "${updated.title}".`,
        href: `/topics/${updated._id.toString()}`,
        dedupeKey: `topic_completed:${updated._id.toString()}:${updated.completedAt?.toISOString() ?? 'done'}`,
      });
    }

    return toTopicDto(updated);
  }

  async archive(ownerId: string, topicId: string): Promise<TopicDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const topicOid = toObjectId(topicId, 'topicId');

    const updated = await this.topicModel
      .findOneAndUpdate(
        { _id: topicOid, ownerId: ownerOid },
        { $set: { isArchived: true } },
        { new: true },
      )
      .exec();

    if (!updated) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Topic not found.', HttpStatus.NOT_FOUND);
    }

    await this.searchIndexingService?.syncNotebooksAndPagesForTopic(updated._id.toString());
    return toTopicDto(updated);
  }

  async restore(ownerId: string, topicId: string): Promise<TopicDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const topicOid = toObjectId(topicId, 'topicId');

    const updated = await this.topicModel
      .findOneAndUpdate(
        { _id: topicOid, ownerId: ownerOid },
        { $set: { isArchived: false } },
        { new: true },
      )
      .exec();

    if (!updated) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Topic not found.', HttpStatus.NOT_FOUND);
    }

    await this.searchIndexingService?.syncNotebooksAndPagesForTopic(updated._id.toString());
    return toTopicDto(updated);
  }

  /**
   * Permanently deletes a topic owned by the authenticated user along with all
   * associated notebooks and their Cloudinary cover assets. Uses a MongoDB
   * transaction when supported by the deployment, with a safe owner-scoped fallback.
   */
  async remove(ownerId: string, topicId: string): Promise<{ message: string; deletedId: string }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const topicOid = toObjectId(topicId, 'topicId');

    let assetPublicIds: string[] = [];

    const session = await this.connection.startSession().catch(() => null);
    if (session) {
      try {
        await session.withTransaction(async () => {
          const existing = await this.topicModel
            .findOne({ _id: topicOid, ownerId: ownerOid })
            .session(session)
            .exec();
          if (!existing) {
            throw new AppException(
              ApiErrorCode.NOT_FOUND,
              'Topic not found.',
              HttpStatus.NOT_FOUND,
            );
          }

          assetPublicIds = await this.notebooksService.deleteByTopicInSession(
            ownerOid,
            topicOid,
            session,
          );

          await this.topicModel
            .findOneAndDelete({ _id: topicOid, ownerId: ownerOid })
            .session(session)
            .exec();
        });
      } catch (error: unknown) {
        if (error instanceof AppException) {
          throw error;
        }
        // Fallback when running against a standalone MongoDB deployment without transactions.
        if (isTransactionUnsupportedError(error)) {
          assetPublicIds = await this.deleteTopicAndNotebooksNonTransactional(ownerOid, topicOid);
        } else {
          throw error;
        }
      } finally {
        await session.endSession();
      }
    } else {
      assetPublicIds = await this.deleteTopicAndNotebooksNonTransactional(ownerOid, topicOid);
    }

    if (assetPublicIds.length > 0) {
      await this.notebooksService.cleanupAssets(assetPublicIds);
    }

    await this.searchIndexingService?.deleteTopicProjection(
      ownerOid.toString(),
      topicOid.toString(),
    );

    return {
      message: 'Topic and associated notebooks permanently deleted.',
      deletedId: topicOid.toString(),
    };
  }

  private async deleteTopicAndNotebooksNonTransactional(
    ownerOid: Types.ObjectId,
    topicOid: Types.ObjectId,
  ): Promise<string[]> {
    const existing = await this.topicModel.findOne({ _id: topicOid, ownerId: ownerOid }).exec();
    if (!existing) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Topic not found.', HttpStatus.NOT_FOUND);
    }

    const assetPublicIds = await this.notebooksService.deleteByTopicInSession(ownerOid, topicOid);
    await this.topicModel.findOneAndDelete({ _id: topicOid, ownerId: ownerOid }).exec();
    return assetPublicIds;
  }

  async reorder(
    ownerId: string,
    dto: ReorderTopicsDto,
  ): Promise<{ message: string; updatedCount: number }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');

    const uniqueIds = new Set(dto.topicIds);
    if (uniqueIds.size !== dto.topicIds.length) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Duplicate topic IDs are not permitted when reordering.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const objectIds = dto.topicIds.map((id) => toObjectId(id, 'topicId'));

    const ownedTopics = await this.topicModel
      .find({ _id: { $in: objectIds }, ownerId: ownerOid })
      .select('_id')
      .lean()
      .exec();

    if (ownedTopics.length !== objectIds.length) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'One or more topics could not be found.',
        HttpStatus.NOT_FOUND,
      );
    }

    const operations = objectIds.map((id, index) => ({
      updateOne: {
        filter: { _id: id, ownerId: ownerOid },
        update: { $set: { sortOrder: index } },
      },
    }));

    const result = await this.topicModel.bulkWrite(operations);
    return {
      message: 'Topics reordered successfully.',
      updatedCount: result.modifiedCount ?? objectIds.length,
    };
  }

  private async findOwnedDocument(ownerId: string, topicId: string): Promise<TopicDocument> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const topicOid = toObjectId(topicId, 'topicId');

    const topic = await this.topicModel.findOne({ _id: topicOid, ownerId: ownerOid }).exec();
    if (!topic) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Topic not found.', HttpStatus.NOT_FOUND);
    }
    return topic;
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
