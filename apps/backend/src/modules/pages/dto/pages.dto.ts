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
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import {
  MAX_PAGES_REORDER_BATCH,
  PAGE_BACKGROUND_TYPES,
  PAGE_CANONICAL_UNIT,
  PAGE_HEX_COLOR_REGEX,
  PAGE_MAX_DIMENSION_MM,
  PAGE_MIN_DIMENSION_MM,
  PAGE_ORIENTATIONS,
  PAGE_TITLE_MAX_LENGTH,
  type PageBackgroundType,
  type PageOrientation,
} from '../pages.constants';
import {
  PAGE_TEMPLATE_IDS,
  type PageStructuredDocument,
  type PageTemplateId,
} from '../page-templates';
import type { NotebookPageDocument } from '../schemas/notebook-page.schema';

export class PageTemplateDto {
  @ApiProperty({ enum: PAGE_TEMPLATE_IDS })
  id!: PageTemplateId;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty({ example: 210 })
  defaultWidth!: number;

  @ApiProperty({ example: 297 })
  defaultHeight!: number;

  @ApiProperty({ example: 'mm' })
  unit!: typeof PAGE_CANONICAL_UNIT;

  @ApiProperty({ enum: PAGE_ORIENTATIONS })
  defaultOrientation!: PageOrientation;

  @ApiProperty({ enum: PAGE_BACKGROUND_TYPES })
  defaultBackgroundType!: PageBackgroundType;

  @ApiProperty({ example: '#fdfcf9' })
  defaultBackgroundColor!: string;

  @ApiProperty()
  defaultDocument!: PageStructuredDocument;

  @ApiProperty()
  preview!: {
    layout: string;
    accent: string;
    badge: string;
  };
}

export class PageHeaderFooterOverrideDto {
  @ApiProperty({ enum: ['inherit', 'custom', 'none'], default: 'inherit' })
  @IsIn(['inherit', 'custom', 'none'])
  mode!: 'inherit' | 'custom' | 'none';

  @ApiProperty({ example: 'Chapter 1', maxLength: 160 })
  @IsString()
  @MaxLength(160)
  text!: string;

  @ApiProperty({ enum: ['left', 'center', 'right'], default: 'left' })
  @IsIn(['left', 'center', 'right'])
  align!: 'left' | 'center' | 'right';
}

export class NotebookPageSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  notebookId!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ example: 1 })
  pageNumber!: number;

  @ApiProperty({ enum: PAGE_TEMPLATE_IDS })
  templateId!: PageTemplateId;

  @ApiProperty({ example: 1 })
  documentVersion!: number;

  @ApiProperty({ example: 1, description: 'Monotonic optimistic-concurrency revision counter' })
  revision!: number;

  @ApiProperty({
    example: 1,
    description: 'Monotonic canvas objects optimistic-concurrency counter',
  })
  canvasRevision!: number;

  @ApiProperty({ example: 210 })
  width!: number;

  @ApiProperty({ example: 297 })
  height!: number;

  @ApiProperty({ example: 'mm' })
  unit!: typeof PAGE_CANONICAL_UNIT;

  @ApiProperty({ enum: PAGE_ORIENTATIONS })
  orientation!: PageOrientation;

  @ApiProperty({ enum: PAGE_BACKGROUND_TYPES })
  backgroundType!: PageBackgroundType;

  @ApiProperty({ example: '#fdfcf9' })
  backgroundColor!: string;

  @ApiProperty({ example: true })
  showPageNumber!: boolean;

  @ApiProperty({ type: PageHeaderFooterOverrideDto })
  headerOverride!: PageHeaderFooterOverrideDto;

  @ApiProperty({ type: PageHeaderFooterOverrideDto })
  footerOverride!: PageHeaderFooterOverrideDto;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class NotebookPageDto extends NotebookPageSummaryDto {
  @ApiProperty()
  document!: PageStructuredDocument;
}

export class CreatePageDto {
  @ApiPropertyOptional({ maxLength: PAGE_TITLE_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_TITLE_MAX_LENGTH)
  title?: string;

  @ApiProperty({ enum: PAGE_TEMPLATE_IDS, default: 'blank' })
  @IsString()
  @IsIn(PAGE_TEMPLATE_IDS)
  templateId!: PageTemplateId;

  @ApiPropertyOptional({ minimum: PAGE_MIN_DIMENSION_MM, maximum: PAGE_MAX_DIMENSION_MM })
  @IsOptional()
  @IsNumber()
  @Min(PAGE_MIN_DIMENSION_MM)
  @Max(PAGE_MAX_DIMENSION_MM)
  width?: number;

  @ApiPropertyOptional({ minimum: PAGE_MIN_DIMENSION_MM, maximum: PAGE_MAX_DIMENSION_MM })
  @IsOptional()
  @IsNumber()
  @Min(PAGE_MIN_DIMENSION_MM)
  @Max(PAGE_MAX_DIMENSION_MM)
  height?: number;

  @ApiPropertyOptional({ enum: PAGE_ORIENTATIONS })
  @IsOptional()
  @IsIn(PAGE_ORIENTATIONS)
  orientation?: PageOrientation;

  @ApiPropertyOptional({ enum: PAGE_BACKGROUND_TYPES })
  @IsOptional()
  @IsIn(PAGE_BACKGROUND_TYPES)
  backgroundType?: PageBackgroundType;

  @ApiPropertyOptional({ example: '#fdfcf9' })
  @IsOptional()
  @IsString()
  @Matches(PAGE_HEX_COLOR_REGEX, { message: 'backgroundColor must be a 6-digit hex color.' })
  backgroundColor?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showPageNumber?: boolean;
}

export class UpdatePageSettingsDto {
  @ApiPropertyOptional({ maxLength: PAGE_TITLE_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(PAGE_TITLE_MAX_LENGTH)
  title?: string;

  @ApiPropertyOptional({ minimum: PAGE_MIN_DIMENSION_MM, maximum: PAGE_MAX_DIMENSION_MM })
  @IsOptional()
  @IsNumber()
  @Min(PAGE_MIN_DIMENSION_MM)
  @Max(PAGE_MAX_DIMENSION_MM)
  width?: number;

  @ApiPropertyOptional({ minimum: PAGE_MIN_DIMENSION_MM, maximum: PAGE_MAX_DIMENSION_MM })
  @IsOptional()
  @IsNumber()
  @Min(PAGE_MIN_DIMENSION_MM)
  @Max(PAGE_MAX_DIMENSION_MM)
  height?: number;

  @ApiPropertyOptional({ enum: PAGE_ORIENTATIONS })
  @IsOptional()
  @IsIn(PAGE_ORIENTATIONS)
  orientation?: PageOrientation;

  @ApiPropertyOptional({ enum: PAGE_BACKGROUND_TYPES })
  @IsOptional()
  @IsIn(PAGE_BACKGROUND_TYPES)
  backgroundType?: PageBackgroundType;

  @ApiPropertyOptional({ example: '#fdfcf9' })
  @IsOptional()
  @IsString()
  @Matches(PAGE_HEX_COLOR_REGEX, { message: 'backgroundColor must be a 6-digit hex color.' })
  backgroundColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showPageNumber?: boolean;

  @ApiPropertyOptional({ type: PageHeaderFooterOverrideDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageHeaderFooterOverrideDto)
  headerOverride?: PageHeaderFooterOverrideDto;

  @ApiPropertyOptional({ type: PageHeaderFooterOverrideDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageHeaderFooterOverrideDto)
  footerOverride?: PageHeaderFooterOverrideDto;

  @ApiPropertyOptional({
    example: 1,
    description: 'Optional expected server revision for optimistic concurrency',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  expectedRevision?: number;
}

export class UpdatePageDocumentDto {
  @ApiProperty({
    description: 'Validated Tiptap/ProseMirror structured JSON document',
    example: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [] }] },
  })
  @IsObject()
  document!: Record<string, unknown>;

  @ApiPropertyOptional({
    example: 1,
    description: 'Expected server revision required for atomic optimistic-concurrency updates',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  expectedRevision?: number;
}

export class ReorderPagesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_PAGES_REORDER_BATCH)
  @IsString({ each: true })
  pageIds!: string[];
}

export class DeletePageResponseDto {
  @ApiProperty()
  message!: string;

  @ApiProperty()
  deletedId!: string;

  @ApiProperty({ example: 2 })
  remainingCount!: number;
}

export class SearchNotebookPagesQueryDto {
  @ApiProperty({ minLength: 1, maxLength: 120 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Search query cannot be empty.' })
  @MaxLength(120)
  q!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value === 'true' || value === true)
  @IsBoolean()
  caseSensitive?: boolean = false;
}

export class NotebookPageSearchMatchDto {
  @ApiProperty()
  pageId!: string;

  @ApiProperty()
  pageNumber!: number;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  matchCount!: number;

  @ApiProperty()
  snippet!: string;
}

export class NotebookPageSearchResponseDto {
  @ApiProperty()
  query!: string;

  @ApiProperty()
  totalMatches!: number;

  @ApiProperty({ type: () => [NotebookPageSearchMatchDto] })
  matches!: NotebookPageSearchMatchDto[];
}

export function toPageSummaryDto(doc: NotebookPageDocument): NotebookPageSummaryDto {
  return {
    id: doc._id.toString(),
    notebookId: doc.notebookId.toString(),
    title: doc.title,
    pageNumber: doc.pageNumber,
    templateId: doc.templateId,
    documentVersion: doc.documentVersion ?? 1,
    revision: doc.revision ?? 1,
    canvasRevision: doc.canvasRevision ?? 1,
    width: doc.width,
    height: doc.height,
    unit: PAGE_CANONICAL_UNIT,
    orientation: doc.orientation,
    backgroundType: doc.backgroundType,
    backgroundColor: doc.backgroundColor,
    showPageNumber: Boolean(doc.showPageNumber),
    headerOverride: {
      mode: doc.headerOverride?.mode ?? 'inherit',
      text: doc.headerOverride?.text ?? '',
      align: doc.headerOverride?.align ?? 'left',
    },
    footerOverride: {
      mode: doc.footerOverride?.mode ?? 'inherit',
      text: doc.footerOverride?.text ?? '',
      align: doc.footerOverride?.align ?? 'center',
    },
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function toPageDto(doc: NotebookPageDocument): NotebookPageDto {
  return {
    ...toPageSummaryDto(doc),
    document: doc.document,
  };
}
