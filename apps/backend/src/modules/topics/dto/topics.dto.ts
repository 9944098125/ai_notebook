import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import type { PaginationMeta } from '../../../common/types/api.types';
import {
  DEFAULT_TOPIC_PAGE_LIMIT,
  MAX_TOPIC_PAGE_LIMIT,
  TOPIC_COLOR_KEYS,
  TOPIC_DESCRIPTION_MAX_LENGTH,
  TOPIC_ICON_KEYS,
  TOPIC_MAX_TAGS,
  TOPIC_SORT_OPTIONS,
  TOPIC_STATUSES,
  TOPIC_TAG_MAX_LENGTH,
  TOPIC_TITLE_MAX_LENGTH,
  type TopicColorKey,
  type TopicIconKey,
  type TopicSortOption,
  type TopicStatus,
} from '../topics.constants';
import type { TopicDocument } from '../schemas/topic.schema';

export class TopicDto {
  @ApiProperty({ example: '676f1c2e9f8e4a0012345678' })
  id!: string;

  @ApiProperty({ example: 'System Design Fundamentals' })
  title!: string;

  @ApiProperty({ example: 'Distributed systems, caching, queues, and consistency models.' })
  description!: string;

  @ApiProperty({ enum: TOPIC_STATUSES, example: 'in_progress' })
  status!: TopicStatus;

  @ApiProperty({ example: '2026-12-30T00:00:00.000Z' })
  startDate!: string;

  @ApiPropertyOptional({ nullable: true, example: '2027-02-15T00:00:00.000Z' })
  targetDate!: string | null;

  @ApiPropertyOptional({ nullable: true, example: null })
  completedAt!: string | null;

  @ApiProperty({ type: [String], example: ['architecture', 'backend'] })
  tags!: string[];

  @ApiProperty({ enum: TOPIC_ICON_KEYS, example: 'code' })
  icon!: TopicIconKey;

  @ApiProperty({ enum: TOPIC_COLOR_KEYS, example: 'sage' })
  color!: TopicColorKey;

  @ApiProperty({ example: false })
  isArchived!: boolean;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiProperty({ example: '2026-12-30T06:30:00.000Z' })
  createdAt!: string;

  @ApiProperty({ example: '2026-12-30T06:30:00.000Z' })
  updatedAt!: string;
}

export class PaginatedTopicsDto {
  @ApiProperty({ type: [TopicDto] })
  items!: TopicDto[];

  @ApiProperty()
  meta!: PaginationMeta;
}

export class TopicSummaryDto {
  @ApiProperty({ example: 4 })
  totalActive!: number;

  @ApiProperty({ example: 1 })
  notStarted!: number;

  @ApiProperty({ example: 2 })
  inProgress!: number;

  @ApiProperty({ example: 1 })
  completed!: number;

  @ApiProperty({ example: 0 })
  archived!: number;

  @ApiProperty({ type: [TopicDto] })
  recentlyUpdated!: TopicDto[];
}

export class CreateTopicDto {
  @ApiProperty({ example: 'System Design Fundamentals', maxLength: TOPIC_TITLE_MAX_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOPIC_TITLE_MAX_LENGTH)
  title!: string;

  @ApiPropertyOptional({ maxLength: TOPIC_DESCRIPTION_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(TOPIC_DESCRIPTION_MAX_LENGTH)
  description?: string;

  @ApiPropertyOptional({ enum: TOPIC_STATUSES, default: 'not_started' })
  @IsOptional()
  @IsIn(TOPIC_STATUSES)
  status?: TopicStatus;

  @ApiPropertyOptional({ example: '2026-12-30' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ nullable: true, example: '2027-02-15' })
  @IsOptional()
  @IsDateString()
  targetDate?: string | null;

  @ApiPropertyOptional({ type: [String], maxItems: TOPIC_MAX_TAGS })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TOPIC_MAX_TAGS)
  @IsString({ each: true })
  @MaxLength(TOPIC_TAG_MAX_LENGTH, { each: true })
  tags?: string[];

  @ApiPropertyOptional({ enum: TOPIC_ICON_KEYS, default: 'folder' })
  @IsOptional()
  @IsIn(TOPIC_ICON_KEYS)
  icon?: TopicIconKey;

  @ApiPropertyOptional({ enum: TOPIC_COLOR_KEYS, default: 'sage' })
  @IsOptional()
  @IsIn(TOPIC_COLOR_KEYS)
  color?: TopicColorKey;
}

export class UpdateTopicDto {
  @ApiPropertyOptional({ maxLength: TOPIC_TITLE_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TOPIC_TITLE_MAX_LENGTH)
  title?: string;

  @ApiPropertyOptional({ maxLength: TOPIC_DESCRIPTION_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(TOPIC_DESCRIPTION_MAX_LENGTH)
  description?: string;

  @ApiPropertyOptional({ enum: TOPIC_STATUSES })
  @IsOptional()
  @IsIn(TOPIC_STATUSES)
  status?: TopicStatus;

  @ApiPropertyOptional({ example: '2026-12-30' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ nullable: true, example: '2027-02-15' })
  @IsOptional()
  @IsDateString()
  targetDate?: string | null;

  @ApiPropertyOptional({ type: [String], maxItems: TOPIC_MAX_TAGS })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TOPIC_MAX_TAGS)
  @IsString({ each: true })
  @MaxLength(TOPIC_TAG_MAX_LENGTH, { each: true })
  tags?: string[];

  @ApiPropertyOptional({ enum: TOPIC_ICON_KEYS })
  @IsOptional()
  @IsIn(TOPIC_ICON_KEYS)
  icon?: TopicIconKey;

  @ApiPropertyOptional({ enum: TOPIC_COLOR_KEYS })
  @IsOptional()
  @IsIn(TOPIC_COLOR_KEYS)
  color?: TopicColorKey;
}

export class ListTopicsQueryDto {
  @ApiPropertyOptional({ enum: TOPIC_STATUSES })
  @IsOptional()
  @IsIn(TOPIC_STATUSES)
  status?: TopicStatus;

  @ApiPropertyOptional({
    description: 'Filter by archive state (defaults to false for active topics)',
    type: Boolean,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsBoolean()
  isArchived?: boolean;

  @ApiPropertyOptional({ description: 'Search by title or description' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ description: 'Comma-separated tags filter' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  tags?: string;

  @ApiPropertyOptional({ enum: TOPIC_SORT_OPTIONS, default: 'updated_desc' })
  @IsOptional()
  @IsIn(TOPIC_SORT_OPTIONS)
  sort?: TopicSortOption;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    default: DEFAULT_TOPIC_PAGE_LIMIT,
    minimum: 1,
    maximum: MAX_TOPIC_PAGE_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_TOPIC_PAGE_LIMIT)
  limit?: number = DEFAULT_TOPIC_PAGE_LIMIT;
}

export class ReorderTopicsDto {
  @ApiProperty({ type: [String], description: 'Ordered list of topic IDs owned by the user' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsString({ each: true })
  topicIds!: string[];
}

export function toTopicDto(topic: TopicDocument): TopicDto {
  return {
    id: topic._id.toString(),
    title: topic.title,
    description: topic.description ?? '',
    status: topic.status,
    startDate: topic.startDate.toISOString(),
    targetDate: topic.targetDate ? topic.targetDate.toISOString() : null,
    completedAt: topic.completedAt ? topic.completedAt.toISOString() : null,
    tags: Array.isArray(topic.tags) ? topic.tags : [],
    icon: topic.icon,
    color: topic.color,
    isArchived: Boolean(topic.isArchived),
    sortOrder: topic.sortOrder ?? 0,
    createdAt: topic.createdAt.toISOString(),
    updatedAt: topic.updatedAt.toISOString(),
  };
}
