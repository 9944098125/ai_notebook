import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { InMemoryRateLimiter } from '../../common/rate-limit/rate-limit.service';
import {
  RECENT_SEARCH_MAX_HISTORY,
  SEARCH_DEFAULT_LIMIT,
  SEARCH_MAX_LIMIT,
  SEARCH_SUGGESTIONS_DEFAULT_LIMIT,
  SEARCH_SUGGESTIONS_MAX_LIMIT,
  type SearchMatchCategory,
} from './search.constants';
import type {
  RecentSearchItemDto,
  SearchQueryDto,
  SearchResponseDto,
  SearchResultItemDto,
  SearchSuggestionItemDto,
  SearchSuggestionsQueryDto,
  SearchSuggestionsResponseDto,
} from './dto/search.dto';
import { RecentSearch } from './schemas/recent-search.schema';
import {
  SearchProjection,
  type SearchProjectionDocument,
} from './schemas/search-projection.schema';
import { SearchIndexingService } from './search-indexing.service';
import {
  buildHighlightSegments,
  buildSafeSnippet,
  escapeRegex,
  sanitizeSearchQuery,
} from './utils/search-text.util';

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

function validateDateRange(
  fromRaw: string | undefined,
  toRaw: string | undefined,
  label: string,
): { from?: Date; to?: Date } {
  const from = fromRaw ? new Date(fromRaw) : undefined;
  const to = toRaw ? new Date(toRaw) : undefined;
  if (from && Number.isNaN(from.getTime())) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      `Invalid ${label}From date.`,
      HttpStatus.BAD_REQUEST,
    );
  }
  if (to && Number.isNaN(to.getTime())) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      `Invalid ${label}To date.`,
      HttpStatus.BAD_REQUEST,
    );
  }
  if (from && to && from.getTime() > to.getTime()) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      `${label}From must be earlier than or equal to ${label}To.`,
      HttpStatus.BAD_REQUEST,
    );
  }
  return { from, to };
}

function resolvePrimaryTitle(doc: SearchProjectionDocument): string {
  if (doc.entityType === 'topic') return doc.topicTitle;
  if (doc.entityType === 'notebook') return doc.notebookTitle;
  return doc.pageTitle;
}

function resolveHref(doc: SearchProjectionDocument, query: string): string {
  if (doc.entityType === 'topic') {
    return `/topics/${doc.entityId.toString()}`;
  }
  if (doc.entityType === 'notebook') {
    return `/notebooks/${doc.entityId.toString()}`;
  }
  const notebookId = doc.notebookId?.toString() ?? '';
  const pageId = doc.pageId?.toString() ?? doc.entityId.toString();
  const params = new URLSearchParams({ pageId });
  if (query) {
    params.set('q', query);
  }
  return `/notebooks/${notebookId}?${params.toString()}`;
}

function classifyMatchAndSnippet(
  doc: SearchProjectionDocument,
  query: string,
): { matchCategory: SearchMatchCategory; snippetSource: string } {
  const qLower = query.toLowerCase();
  const title = resolvePrimaryTitle(doc);
  if (!qLower) {
    return {
      matchCategory: 'content',
      snippetSource: doc.plainText || doc.assetKeywords || title,
    };
  }

  const tokens = qLower.split(/\s+/).filter(Boolean);
  const containsAny = (text: string) => {
    if (!text) return false;
    const lower = text.toLowerCase();
    return tokens.some((t) => lower.includes(t));
  };

  if (containsAny(title)) {
    return {
      matchCategory: 'title',
      snippetSource: doc.plainText || doc.recognizedText || doc.assetKeywords || title,
    };
  }
  if (containsAny(doc.recognizedText)) {
    return { matchCategory: 'handwriting', snippetSource: doc.recognizedText };
  }
  if (containsAny(doc.assetKeywords)) {
    return { matchCategory: 'image', snippetSource: doc.assetKeywords };
  }
  if (containsAny(doc.tableText)) {
    return { matchCategory: 'table', snippetSource: doc.tableText };
  }
  if (containsAny(doc.listText)) {
    return { matchCategory: 'list', snippetSource: doc.listText };
  }
  if ((doc.tags ?? []).some((tag) => containsAny(tag))) {
    return {
      matchCategory: 'tag',
      snippetSource: `Tags: ${(doc.tags ?? []).join(', ')}`,
    };
  }
  return {
    matchCategory: 'content',
    snippetSource: doc.plainText || title,
  };
}

@Injectable()
export class SearchService {
  private readonly searchLimiter = new InMemoryRateLimiter({
    ttlMs: 60_000,
    maxRequests: 60,
  });
  private readonly suggestionLimiter = new InMemoryRateLimiter({
    ttlMs: 60_000,
    maxRequests: 120,
  });

  constructor(
    @InjectModel(SearchProjection.name)
    private readonly projectionModel: Model<SearchProjection>,
    @InjectModel(RecentSearch.name)
    private readonly recentSearchModel: Model<RecentSearch>,
    private readonly indexingService: SearchIndexingService,
  ) {}

  async search(ownerId: string, queryDto: SearchQueryDto): Promise<SearchResponseDto> {
    const rateDecision = this.searchLimiter.consume(ownerId);
    if (!rateDecision.allowed) {
      throw new AppException(
        ApiErrorCode.RATE_LIMIT_EXCEEDED,
        `Search rate limit exceeded. Try again in ${rateDecision.retryAfterSeconds}s.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const ownerOid = toObjectId(ownerId, 'ownerId');
    await this.indexingService.ensureOwnerHasProjections(ownerId);

    const sanitizedQuery = sanitizeSearchQuery(queryDto.q ?? '');
    const page = Math.max(1, queryDto.page ?? 1);
    const limit = Math.min(SEARCH_MAX_LIMIT, Math.max(1, queryDto.limit ?? SEARCH_DEFAULT_LIMIT));
    const skip = (page - 1) * limit;

    const createdRange = validateDateRange(queryDto.createdFrom, queryDto.createdTo, 'created');
    const updatedRange = validateDateRange(queryDto.updatedFrom, queryDto.updatedTo, 'updated');

    const filter: Record<string, unknown> = {
      ownerId: ownerOid,
    };

    if (!queryDto.includeArchived) {
      filter.isArchived = false;
    }
    if (queryDto.entityType) {
      filter.entityType = queryDto.entityType;
    }
    if (queryDto.topicId) {
      filter.topicId = toObjectId(queryDto.topicId, 'topicId');
    }
    if (queryDto.notebookId) {
      filter.notebookId = toObjectId(queryDto.notebookId, 'notebookId');
    }
    if (queryDto.pageTemplate) {
      filter.pageTemplate = queryDto.pageTemplate;
    }
    if (queryDto.tags && queryDto.tags.length > 0) {
      filter.tags = { $in: queryDto.tags.map((t) => t.trim().toLowerCase()).filter(Boolean) };
    }
    if (createdRange.from || createdRange.to) {
      filter.entityCreatedAt = {
        ...(createdRange.from ? { $gte: createdRange.from } : {}),
        ...(createdRange.to ? { $lte: createdRange.to } : {}),
      };
    }
    if (updatedRange.from || updatedRange.to) {
      filter.entityUpdatedAt = {
        ...(updatedRange.from ? { $gte: updatedRange.from } : {}),
        ...(updatedRange.to ? { $lte: updatedRange.to } : {}),
      };
    }

    const hasQuery = sanitizedQuery.length > 0;
    if (hasQuery) {
      filter.$text = { $search: sanitizedQuery };
    }

    const [docs, total] = await Promise.all([
      hasQuery
        ? this.projectionModel
            .find(filter, { score: { $meta: 'textScore' } })
            .sort({ score: { $meta: 'textScore' }, entityUpdatedAt: -1, _id: -1 })
            .skip(skip)
            .limit(limit)
            .exec()
        : this.projectionModel
            .find(filter)
            .sort({ entityUpdatedAt: -1, _id: -1 })
            .skip(skip)
            .limit(limit)
            .exec(),
      this.projectionModel.countDocuments(filter).exec(),
    ]);

    const items: SearchResultItemDto[] = docs.map((doc) => {
      const title = resolvePrimaryTitle(doc);
      const { matchCategory, snippetSource } = classifyMatchAndSnippet(doc, sanitizedQuery);
      const snippet = buildSafeSnippet(snippetSource, sanitizedQuery, 180);

      return {
        id: doc._id.toString(),
        entityType: doc.entityType,
        entityId: doc.entityId.toString(),
        topicId: doc.topicId ? doc.topicId.toString() : null,
        notebookId: doc.notebookId ? doc.notebookId.toString() : null,
        pageId: doc.pageId ? doc.pageId.toString() : null,
        pageNumber: doc.pageNumber ?? null,
        topicTitle: doc.topicTitle,
        notebookTitle: doc.notebookTitle,
        pageTitle: doc.pageTitle,
        title,
        titleHighlights: buildHighlightSegments(title, sanitizedQuery),
        snippet,
        snippetHighlights: buildHighlightSegments(snippet, sanitizedQuery),
        matchCategory,
        tags: doc.tags ?? [],
        pageTemplate: doc.pageTemplate ?? null,
        createdAt: doc.entityCreatedAt.toISOString(),
        updatedAt: doc.entityUpdatedAt.toISOString(),
        href: resolveHref(doc, sanitizedQuery),
      };
    });

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return {
      query: sanitizedQuery,
      items,
      meta: {
        page,
        limit,
        totalItems: total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
      strategy: hasQuery ? 'mongodb_text_index' : 'mongodb_filtered_index',
    };
  }

  async getSuggestions(
    ownerId: string,
    queryDto: SearchSuggestionsQueryDto,
  ): Promise<SearchSuggestionsResponseDto> {
    const rateDecision = this.suggestionLimiter.consume(ownerId);
    if (!rateDecision.allowed) {
      throw new AppException(
        ApiErrorCode.RATE_LIMIT_EXCEEDED,
        `Suggestion rate limit exceeded. Try again in ${rateDecision.retryAfterSeconds}s.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const ownerOid = toObjectId(ownerId, 'ownerId');
    const sanitizedQuery = sanitizeSearchQuery(queryDto.q ?? '');
    const limit = Math.min(
      SEARCH_SUGGESTIONS_MAX_LIMIT,
      Math.max(1, queryDto.limit ?? SEARCH_SUGGESTIONS_DEFAULT_LIMIT),
    );

    const items: SearchSuggestionItemDto[] = [];

    if (!sanitizedQuery) {
      const recent = await this.recentSearchModel
        .find({ ownerId: ownerOid })
        .sort({ lastSearchedAt: -1 })
        .limit(limit)
        .exec();
      for (const r of recent) {
        items.push({
          id: `recent:${r._id.toString()}`,
          kind: 'recent',
          label: r.query,
          subtitle: 'Recent search',
          href: null,
          query: r.query,
        });
      }
      return { query: '', items };
    }

    const prefixRegex = new RegExp(`^${escapeRegex(sanitizedQuery.toLowerCase())}`);
    const recentLimit = Math.min(3, limit);
    const entityLimit = Math.max(1, limit - 1);

    const [recentMatches, entityMatches] = await Promise.all([
      this.recentSearchModel
        .find({ ownerId: ownerOid, normalizedQuery: prefixRegex })
        .sort({ lastSearchedAt: -1 })
        .limit(recentLimit)
        .exec(),
      this.projectionModel
        .find({
          ownerId: ownerOid,
          isArchived: false,
          searchTitle: prefixRegex,
        })
        .sort({ entityUpdatedAt: -1 })
        .limit(entityLimit)
        .exec(),
    ]);

    for (const r of recentMatches) {
      items.push({
        id: `recent:${r._id.toString()}`,
        kind: 'recent',
        label: r.query,
        subtitle: 'Recent search',
        href: null,
        query: r.query,
      });
    }

    for (const doc of entityMatches) {
      if (items.length >= limit) break;
      const title = resolvePrimaryTitle(doc);
      const subtitle =
        doc.entityType === 'topic'
          ? 'Topic'
          : doc.entityType === 'notebook'
            ? doc.topicTitle
              ? `Notebook · ${doc.topicTitle}`
              : 'Independent Notebook'
            : [doc.topicTitle, doc.notebookTitle, doc.pageNumber ? `Page ${doc.pageNumber}` : '']
                .filter(Boolean)
                .join(' · ');

      items.push({
        id: `entity:${doc.entityId.toString()}`,
        kind: doc.entityType,
        label: title,
        subtitle,
        href: resolveHref(doc, sanitizedQuery),
        query: null,
      });
    }

    return { query: sanitizedQuery, items };
  }

  async listRecentSearches(ownerId: string): Promise<RecentSearchItemDto[]> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const records = await this.recentSearchModel
      .find({ ownerId: ownerOid })
      .sort({ lastSearchedAt: -1 })
      .limit(RECENT_SEARCH_MAX_HISTORY)
      .exec();

    return records.map((r) => ({
      id: r._id.toString(),
      query: r.query,
      lastSearchedAt: r.lastSearchedAt.toISOString(),
    }));
  }

  async recordRecentSearch(ownerId: string, rawQuery: string): Promise<RecentSearchItemDto | null> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const query = sanitizeSearchQuery(rawQuery);
    if (query.length < 2) {
      return null;
    }

    const normalizedQuery = query.toLowerCase();
    const now = new Date();

    const saved = await this.recentSearchModel
      .findOneAndUpdate(
        { ownerId: ownerOid, normalizedQuery },
        {
          $set: {
            query,
            normalizedQuery,
            lastSearchedAt: now,
          },
        },
        { upsert: true, new: true },
      )
      .exec();

    // Enforce bounded per-user history size.
    const overflow = await this.recentSearchModel
      .find({ ownerId: ownerOid })
      .sort({ lastSearchedAt: -1 })
      .skip(RECENT_SEARCH_MAX_HISTORY)
      .select('_id')
      .lean()
      .exec();

    if (overflow.length > 0) {
      await this.recentSearchModel
        .deleteMany({ _id: { $in: overflow.map((o) => o._id) }, ownerId: ownerOid })
        .exec();
    }

    return {
      id: saved._id.toString(),
      query: saved.query,
      lastSearchedAt: saved.lastSearchedAt.toISOString(),
    };
  }

  async clearRecentSearches(ownerId: string): Promise<{ deletedCount: number }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const result = await this.recentSearchModel.deleteMany({ ownerId: ownerOid }).exec();
    return { deletedCount: result.deletedCount ?? 0 };
  }
}
