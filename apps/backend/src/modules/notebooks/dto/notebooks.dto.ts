import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import type { PaginationMeta } from '../../../common/types/api.types';
import {
  COVER_COLORS,
  COVER_GRADIENTS,
  COVER_ICONS,
  COVER_PATTERNS,
  COVER_TYPES,
  DEFAULT_NOTEBOOK_PAGE_LIMIT,
  MAX_NOTEBOOK_PAGE_LIMIT,
  NOTEBOOK_DESCRIPTION_MAX_LENGTH,
  NOTEBOOK_SORT_OPTIONS,
  NOTEBOOK_SUBTITLE_MAX_LENGTH,
  NOTEBOOK_TITLE_MAX_LENGTH,
  type CoverColor,
  type CoverGradient,
  type CoverIcon,
  type CoverPattern,
  type CoverType,
  type NotebookSortOption,
} from '../notebooks.constants';
import type { NotebookDocument } from '../schemas/notebook.schema';

export class HeaderFooterConfigDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  enabled!: boolean;

  @ApiProperty({ example: 'Distributed Systems Notes', maxLength: 160 })
  @IsString()
  @MaxLength(160)
  text!: string;

  @ApiProperty({ enum: ['left', 'center', 'right'], default: 'left' })
  @IsIn(['left', 'center', 'right'])
  align!: 'left' | 'center' | 'right';
}

export class NotebookDto {
  @ApiProperty({ example: '676f1c2e9f8e4a0012345699' })
  id!: string;

  @ApiPropertyOptional({ nullable: true, example: '676f1c2e9f8e4a0012345611' })
  topicId!: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'Distributed Systems' })
  topicTitle!: string | null;

  @ApiPropertyOptional({ example: false })
  topicIsArchived!: boolean;

  @ApiProperty({ example: 'Raft Consensus Notes' })
  title!: string;

  @ApiProperty({ example: 'Core algorithms, proofs, and diagrams.' })
  description!: string;

  @ApiProperty({ example: 'Fall 2026' })
  subtitle!: string;

  @ApiProperty({ enum: COVER_TYPES })
  coverType!: CoverType;

  @ApiProperty({ enum: COVER_COLORS })
  coverColor!: CoverColor;

  @ApiProperty({ enum: COVER_GRADIENTS })
  coverGradient!: CoverGradient;

  @ApiProperty({ enum: COVER_PATTERNS })
  coverPattern!: CoverPattern;

  @ApiProperty({ enum: COVER_ICONS })
  coverIcon!: CoverIcon;

  @ApiPropertyOptional({ nullable: true })
  coverImageUrl!: string | null;

  @ApiProperty({ example: false })
  isFavorite!: boolean;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiPropertyOptional({ nullable: true })
  lastOpenedAt!: string | null;

  @ApiProperty({ type: HeaderFooterConfigDto })
  defaultHeader!: HeaderFooterConfigDto;

  @ApiProperty({ type: HeaderFooterConfigDto })
  defaultFooter!: HeaderFooterConfigDto;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class PaginatedNotebooksDto {
  @ApiProperty({ type: [NotebookDto] })
  items!: NotebookDto[];

  @ApiProperty()
  meta!: PaginationMeta;
}

export class NotebookSummaryDto {
  @ApiProperty({ example: 4 })
  totalNotebooks!: number;

  @ApiProperty({ example: 1 })
  independentCount!: number;

  @ApiProperty({ example: 2 })
  favoriteCount!: number;

  @ApiProperty({ type: [NotebookDto] })
  recentlyOpened!: NotebookDto[];
}

export class CreateNotebookDto {
  @ApiProperty({ maxLength: NOTEBOOK_TITLE_MAX_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(NOTEBOOK_TITLE_MAX_LENGTH)
  title!: string;

  @ApiPropertyOptional({ maxLength: NOTEBOOK_DESCRIPTION_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(NOTEBOOK_DESCRIPTION_MAX_LENGTH)
  description?: string;

  @ApiPropertyOptional({ maxLength: NOTEBOOK_SUBTITLE_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(NOTEBOOK_SUBTITLE_MAX_LENGTH)
  subtitle?: string;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Topic ObjectId, or null for independent notebook',
  })
  @IsOptional()
  @IsString()
  topicId?: string | null;

  @ApiPropertyOptional({ enum: COVER_TYPES, default: 'gradient' })
  @IsOptional()
  @IsIn(COVER_TYPES)
  coverType?: CoverType;

  @ApiPropertyOptional({ enum: COVER_COLORS, default: 'sage' })
  @IsOptional()
  @IsIn(COVER_COLORS)
  coverColor?: CoverColor;

  @ApiPropertyOptional({ enum: COVER_GRADIENTS, default: 'forest' })
  @IsOptional()
  @IsIn(COVER_GRADIENTS)
  coverGradient?: CoverGradient;

  @ApiPropertyOptional({ enum: COVER_PATTERNS, default: 'dots' })
  @IsOptional()
  @IsIn(COVER_PATTERNS)
  coverPattern?: CoverPattern;

  @ApiPropertyOptional({ enum: COVER_ICONS, default: 'book' })
  @IsOptional()
  @IsIn(COVER_ICONS)
  coverIcon?: CoverIcon;

  @ApiPropertyOptional({ type: HeaderFooterConfigDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => HeaderFooterConfigDto)
  defaultHeader?: HeaderFooterConfigDto;

  @ApiPropertyOptional({ type: HeaderFooterConfigDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => HeaderFooterConfigDto)
  defaultFooter?: HeaderFooterConfigDto;
}

export class UpdateNotebookDto {
  @ApiPropertyOptional({ maxLength: NOTEBOOK_TITLE_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(NOTEBOOK_TITLE_MAX_LENGTH)
  title?: string;

  @ApiPropertyOptional({ maxLength: NOTEBOOK_DESCRIPTION_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(NOTEBOOK_DESCRIPTION_MAX_LENGTH)
  description?: string;

  @ApiPropertyOptional({ maxLength: NOTEBOOK_SUBTITLE_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(NOTEBOOK_SUBTITLE_MAX_LENGTH)
  subtitle?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  topicId?: string | null;

  @ApiPropertyOptional({ enum: COVER_TYPES })
  @IsOptional()
  @IsIn(COVER_TYPES)
  coverType?: CoverType;

  @ApiPropertyOptional({ enum: COVER_COLORS })
  @IsOptional()
  @IsIn(COVER_COLORS)
  coverColor?: CoverColor;

  @ApiPropertyOptional({ enum: COVER_GRADIENTS })
  @IsOptional()
  @IsIn(COVER_GRADIENTS)
  coverGradient?: CoverGradient;

  @ApiPropertyOptional({ enum: COVER_PATTERNS })
  @IsOptional()
  @IsIn(COVER_PATTERNS)
  coverPattern?: CoverPattern;

  @ApiPropertyOptional({ enum: COVER_ICONS })
  @IsOptional()
  @IsIn(COVER_ICONS)
  coverIcon?: CoverIcon;

  @ApiPropertyOptional({ type: HeaderFooterConfigDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => HeaderFooterConfigDto)
  defaultHeader?: HeaderFooterConfigDto;

  @ApiPropertyOptional({ type: HeaderFooterConfigDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => HeaderFooterConfigDto)
  defaultFooter?: HeaderFooterConfigDto;
}

const parseOptionalBool = ({ value }: { value: unknown }) => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return value;
};

export class ListNotebooksQueryDto {
  @ApiPropertyOptional({ description: 'Filter by topic ObjectId' })
  @IsOptional()
  @IsString()
  topicId?: string;

  @ApiPropertyOptional({
    type: Boolean,
    description: 'When true, return only independent notebooks',
  })
  @IsOptional()
  @Transform(parseOptionalBool)
  @IsBoolean()
  independent?: boolean;

  @ApiPropertyOptional({ type: Boolean, description: 'When true, return only favorited notebooks' })
  @IsOptional()
  @Transform(parseOptionalBool)
  @IsBoolean()
  isFavorite?: boolean;

  @ApiPropertyOptional({
    type: Boolean,
    description: 'When true, include notebooks whose associated topic is archived',
  })
  @IsOptional()
  @Transform(parseOptionalBool)
  @IsBoolean()
  includeArchivedTopics?: boolean;

  @ApiPropertyOptional({ description: 'Search by title, subtitle, or description' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: NOTEBOOK_SORT_OPTIONS, default: 'updated_desc' })
  @IsOptional()
  @IsIn(NOTEBOOK_SORT_OPTIONS)
  sort?: NotebookSortOption;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    default: DEFAULT_NOTEBOOK_PAGE_LIMIT,
    minimum: 1,
    maximum: MAX_NOTEBOOK_PAGE_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_NOTEBOOK_PAGE_LIMIT)
  limit?: number = DEFAULT_NOTEBOOK_PAGE_LIMIT;
}

export class ReorderNotebooksDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsString({ each: true })
  notebookIds!: string[];
}

export interface TopicLookupInfo {
  title: string;
  isArchived: boolean;
}

export function toNotebookDto(
  doc: NotebookDocument,
  topicMap?: Map<string, TopicLookupInfo>,
): NotebookDto {
  const topicIdStr = doc.topicId ? doc.topicId.toString() : null;
  const topicInfo = topicIdStr && topicMap ? topicMap.get(topicIdStr) : undefined;

  return {
    id: doc._id.toString(),
    topicId: topicIdStr,
    topicTitle: topicInfo?.title ?? null,
    topicIsArchived: topicInfo?.isArchived ?? false,
    title: doc.title,
    description: doc.description ?? '',
    subtitle: doc.subtitle ?? '',
    coverType: doc.coverType,
    coverColor: doc.coverColor,
    coverGradient: doc.coverGradient,
    coverPattern: doc.coverPattern,
    coverIcon: doc.coverIcon,
    coverImageUrl: doc.coverImageUrl ?? null,
    isFavorite: Boolean(doc.isFavorite),
    sortOrder: doc.sortOrder ?? 0,
    lastOpenedAt: doc.lastOpenedAt ? doc.lastOpenedAt.toISOString() : null,
    defaultHeader: {
      enabled: Boolean(doc.defaultHeader?.enabled),
      text: doc.defaultHeader?.text ?? '',
      align: doc.defaultHeader?.align ?? 'left',
    },
    defaultFooter: {
      enabled: Boolean(doc.defaultFooter?.enabled),
      text: doc.defaultFooter?.text ?? '',
      align: doc.defaultFooter?.align ?? 'center',
    },
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
