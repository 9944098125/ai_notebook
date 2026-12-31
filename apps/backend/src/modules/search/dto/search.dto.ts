import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import type { PaginationMeta } from '../../../common/types/api.types';
import { PAGE_TEMPLATE_IDS, type PageTemplateId } from '../../pages/page-templates';
import {
  SEARCH_DEFAULT_LIMIT,
  SEARCH_ENTITY_TYPES,
  SEARCH_MAX_LIMIT,
  SEARCH_MAX_QUERY_LENGTH,
  SEARCH_MAX_TAGS,
  SEARCH_SUGGESTIONS_DEFAULT_LIMIT,
  SEARCH_SUGGESTIONS_MAX_LIMIT,
  type SearchEntityType,
  type SearchMatchCategory,
} from '../search.constants';
import type { HighlightSegment } from '../utils/search-text.util';

export class SearchQueryDto {
  @ApiPropertyOptional({ description: 'Search query text', maxLength: SEARCH_MAX_QUERY_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(SEARCH_MAX_QUERY_LENGTH)
  q?: string;

  @ApiPropertyOptional({ description: 'Filter by Topic ID' })
  @IsOptional()
  @IsMongoId()
  topicId?: string;

  @ApiPropertyOptional({ description: 'Filter by Notebook ID' })
  @IsOptional()
  @IsMongoId()
  notebookId?: string;

  @ApiPropertyOptional({ enum: PAGE_TEMPLATE_IDS, description: 'Filter by page template' })
  @IsOptional()
  @IsIn(PAGE_TEMPLATE_IDS)
  pageTemplate?: PageTemplateId;

  @ApiPropertyOptional({
    type: [String],
    description: 'Filter by topic tags (comma-separated or repeated query params)',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (Array.isArray(value)) {
      return value
        .flatMap((v) => String(v).split(','))
        .map((v) => v.trim())
        .filter(Boolean);
    }
    if (typeof value === 'string') {
      return value
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
    }
    return [];
  })
  @IsArray()
  @ArrayMaxSize(SEARCH_MAX_TAGS)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tags?: string[];

  @ApiPropertyOptional({ description: 'Filter entities created on/after ISO timestamp' })
  @IsOptional()
  @IsDateString()
  createdFrom?: string;

  @ApiPropertyOptional({ description: 'Filter entities created on/before ISO timestamp' })
  @IsOptional()
  @IsDateString()
  createdTo?: string;

  @ApiPropertyOptional({ description: 'Filter entities updated on/after ISO timestamp' })
  @IsOptional()
  @IsDateString()
  updatedFrom?: string;

  @ApiPropertyOptional({ description: 'Filter entities updated on/before ISO timestamp' })
  @IsOptional()
  @IsDateString()
  updatedTo?: string;

  @ApiPropertyOptional({ enum: SEARCH_ENTITY_TYPES, description: 'Filter by entity type' })
  @IsOptional()
  @IsIn(SEARCH_ENTITY_TYPES)
  entityType?: SearchEntityType;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value === true || value === 'true')
  @IsBoolean()
  includeArchived?: boolean;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: SEARCH_DEFAULT_LIMIT, minimum: 1, maximum: SEARCH_MAX_LIMIT })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(SEARCH_MAX_LIMIT)
  limit?: number = SEARCH_DEFAULT_LIMIT;
}

export class SearchSuggestionsQueryDto {
  @ApiPropertyOptional({ maxLength: SEARCH_MAX_QUERY_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(SEARCH_MAX_QUERY_LENGTH)
  q?: string;

  @ApiPropertyOptional({
    default: SEARCH_SUGGESTIONS_DEFAULT_LIMIT,
    minimum: 1,
    maximum: SEARCH_SUGGESTIONS_MAX_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(SEARCH_SUGGESTIONS_MAX_LIMIT)
  limit?: number = SEARCH_SUGGESTIONS_DEFAULT_LIMIT;
}

export class RecordRecentSearchDto {
  @ApiProperty({ maxLength: SEARCH_MAX_QUERY_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(SEARCH_MAX_QUERY_LENGTH)
  q!: string;
}

export type SearchHighlightSegmentDto = HighlightSegment;

export interface SearchResultItemDto {
  id: string;
  entityType: SearchEntityType;
  entityId: string;
  topicId: string | null;
  notebookId: string | null;
  pageId: string | null;
  pageNumber: number | null;
  topicTitle: string;
  notebookTitle: string;
  pageTitle: string;
  title: string;
  titleHighlights: SearchHighlightSegmentDto[];
  snippet: string;
  snippetHighlights: SearchHighlightSegmentDto[];
  matchCategory: SearchMatchCategory;
  tags: string[];
  pageTemplate: PageTemplateId | null;
  createdAt: string;
  updatedAt: string;
  href: string;
}

export interface SearchResponseDto {
  query: string;
  items: SearchResultItemDto[];
  meta: PaginationMeta;
  strategy: 'mongodb_text_index' | 'mongodb_filtered_index';
}

export interface SearchSuggestionItemDto {
  id: string;
  kind: 'recent' | SearchEntityType;
  label: string;
  subtitle: string;
  href: string | null;
  query: string | null;
}

export interface SearchSuggestionsResponseDto {
  query: string;
  items: SearchSuggestionItemDto[];
}

export interface RecentSearchItemDto {
  id: string;
  query: string;
  lastSearchedAt: string;
}
