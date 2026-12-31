import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { AiMessage } from '../ai/schemas/ai-message.schema';
import { Asset } from '../assets/schemas/asset.schema';
import { Notebook } from '../notebooks/schemas/notebook.schema';
import { NotebookPage } from '../pages/schemas/notebook-page.schema';
import { PageVersion } from '../pages/schemas/page-version.schema';
import { Topic } from '../topics/schemas/topic.schema';
import type {
  AnalyticsQueryDto,
  AnalyticsRange,
  AnalyticsSummaryResponseDto,
  AnalyticsTrendPointDto,
} from './dto/analytics.dto';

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

function normalizeTimezone(raw?: string): string {
  const candidate = (raw ?? 'UTC').trim() || 'UTC';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: candidate });
    return candidate;
  } catch {
    return 'UTC';
  }
}

function formatDayInZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function rangeDays(range: AnalyticsRange): number {
  switch (range) {
    case '7d':
      return 7;
    case '90d':
      return 90;
    case '30d':
    case 'all':
    default:
      return 30;
  }
}

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectModel(Topic.name) private readonly topicModel: Model<Topic>,
    @InjectModel(Notebook.name) private readonly notebookModel: Model<Notebook>,
    @InjectModel(NotebookPage.name) private readonly pageModel: Model<NotebookPage>,
    @InjectModel(PageVersion.name) private readonly versionModel: Model<PageVersion>,
    @InjectModel(Asset.name) private readonly assetModel: Model<Asset>,
    @InjectModel(AiMessage.name) private readonly aiMessageModel: Model<AiMessage>,
  ) {}

  async getSummary(
    ownerId: string,
    query: AnalyticsQueryDto,
  ): Promise<AnalyticsSummaryResponseDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const rangeKey: AnalyticsRange = query.range ?? '30d';
    const timezone = normalizeTimezone(query.tz);
    const days = rangeDays(rangeKey);
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
    const filterStart = rangeKey === 'all' ? null : startDate;
    const trendFilter = { createdAt: { $gte: startDate, $lte: endDate } };
    const updatedTrendFilter = { updatedAt: { $gte: startDate, $lte: endDate } };

    const [
      topicStats,
      notebookStats,
      totalPages,
      totalVersions,
      assetStats,
      aiStats,
      templateAgg,
      recentPages,
      pagesTrendAgg,
      notebooksTrendAgg,
      topicsTrendAgg,
      aiTrendAgg,
    ] = await Promise.all([
      this.topicModel
        .aggregate<{ _id: { status: string; isArchived: boolean }; count: number }>([
          { $match: { ownerId: ownerOid } },
          {
            $group: {
              _id: { status: '$status', isArchived: '$isArchived' },
              count: { $sum: 1 },
            },
          },
        ])
        .exec(),
      this.notebookModel
        .aggregate<{
          _id: null;
          total: number;
          favorites: number;
          independent: number;
        }>([
          { $match: { ownerId: ownerOid } },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              favorites: { $sum: { $cond: [{ $eq: ['$isFavorite', true] }, 1, 0] } },
              independent: { $sum: { $cond: [{ $eq: ['$topicId', null] }, 1, 0] } },
            },
          },
        ])
        .exec(),
      this.pageModel.countDocuments({ ownerId: ownerOid }).exec(),
      this.versionModel.countDocuments({ ownerId: ownerOid }).exec(),
      this.assetModel
        .aggregate<{ _id: null; count: number; bytes: number }>([
          { $match: { ownerId: ownerOid, status: { $ne: 'deleted' } } },
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              bytes: { $sum: { $ifNull: ['$fileSize', 0] } },
            },
          },
        ])
        .exec(),
      this.aiMessageModel
        .aggregate<{ _id: null; count: number; tokens: number }>([
          {
            $match: {
              ownerId: ownerOid,
              ...(filterStart ? { createdAt: { $gte: filterStart, $lte: endDate } } : {}),
            },
          },
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              tokens: { $sum: { $ifNull: ['$usage.totalTokens', 0] } },
            },
          },
        ])
        .exec(),
      this.pageModel
        .aggregate<{ _id: string; count: number }>([
          { $match: { ownerId: ownerOid } },
          { $group: { _id: { $ifNull: ['$templateId', 'blank'] }, count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 12 },
        ])
        .exec(),
      this.pageModel
        .find({ ownerId: ownerOid })
        .sort({ updatedAt: -1 })
        .limit(5)
        .select('_id notebookId title pageNumber updatedAt')
        .lean()
        .exec(),
      this.pageModel
        .aggregate<{ _id: string; count: number }>([
          { $match: { ownerId: ownerOid, ...updatedTrendFilter } },
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m-%d', date: '$updatedAt', timezone } },
              count: { $sum: 1 },
            },
          },
        ])
        .exec(),
      this.notebookModel
        .aggregate<{ _id: string; count: number }>([
          { $match: { ownerId: ownerOid, ...trendFilter } },
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone } },
              count: { $sum: 1 },
            },
          },
        ])
        .exec(),
      this.topicModel
        .aggregate<{ _id: string; count: number }>([
          { $match: { ownerId: ownerOid, ...trendFilter } },
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone } },
              count: { $sum: 1 },
            },
          },
        ])
        .exec(),
      this.aiMessageModel
        .aggregate<{ _id: string; count: number }>([
          { $match: { ownerId: ownerOid, ...trendFilter } },
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone } },
              count: { $sum: 1 },
            },
          },
        ])
        .exec(),
    ]);

    let totalTopics = 0;
    let activeTopics = 0;
    let archivedTopics = 0;
    let completedTopics = 0;
    let inProgressTopics = 0;
    let notStartedTopics = 0;

    for (const row of topicStats) {
      totalTopics += row.count;
      if (row._id.isArchived) {
        archivedTopics += row.count;
      } else {
        activeTopics += row.count;
        if (row._id.status === 'completed') completedTopics += row.count;
        else if (row._id.status === 'in_progress') inProgressTopics += row.count;
        else notStartedTopics += row.count;
      }
    }

    const pagesMap = new Map(pagesTrendAgg.map((r) => [r._id, r.count]));
    const nbMap = new Map(notebooksTrendAgg.map((r) => [r._id, r.count]));
    const topicMap = new Map(topicsTrendAgg.map((r) => [r._id, r.count]));
    const aiMap = new Map(aiTrendAgg.map((r) => [r._id, r.count]));

    const activityTrend: AnalyticsTrendPointDto[] = [];
    for (let i = 0; i < days; i += 1) {
      const d = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
      const key = formatDayInZone(d, timezone);
      activityTrend.push({
        date: key,
        pagesUpdated: pagesMap.get(key) ?? 0,
        notebooksCreated: nbMap.get(key) ?? 0,
        topicsCreated: topicMap.get(key) ?? 0,
        aiMessages: aiMap.get(key) ?? 0,
      });
    }

    const nb = notebookStats[0];
    const asset = assetStats[0];
    const ai = aiStats[0];

    return {
      range: {
        key: rangeKey,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        timezone,
      },
      overview: {
        totalTopics,
        activeTopics,
        archivedTopics,
        completedTopics,
        inProgressTopics,
        notStartedTopics,
        totalNotebooks: nb?.total ?? 0,
        favoriteNotebooks: nb?.favorites ?? 0,
        independentNotebooks: nb?.independent ?? 0,
        totalPages,
        totalVersions,
        totalAssets: asset?.count ?? 0,
        totalAssetBytes: asset?.bytes ?? 0,
        totalAiMessages: ai?.count ?? 0,
        totalAiTokens: ai?.tokens ?? 0,
      },
      activityTrend,
      topicsBreakdown: [
        { key: 'not_started', count: notStartedTopics },
        { key: 'in_progress', count: inProgressTopics },
        { key: 'completed', count: completedTopics },
        { key: 'archived', count: archivedTopics },
      ],
      templatesBreakdown: templateAgg.map((r) => ({ key: r._id, count: r.count })),
      recentPages: recentPages.map((p) => ({
        id: p._id.toString(),
        notebookId: p.notebookId.toString(),
        title: p.title,
        pageNumber: p.pageNumber,
        updatedAt: new Date(p.updatedAt).toISOString(),
      })),
    };
  }
}
