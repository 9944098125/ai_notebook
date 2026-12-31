import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

import {
  PAGE_BACKGROUND_TYPES,
  PAGE_CANONICAL_UNIT,
  PAGE_ORIENTATIONS,
  type PageBackgroundType,
  type PageOrientation,
} from '../pages.constants';
import type { PageStructuredDocument } from '../page-templates';
import {
  PAGE_VERSION_LABEL_MAX_LENGTH,
  PAGE_VERSION_REASONS,
  PAGE_VERSION_SNAPSHOT_TYPES,
  PAGE_VERSIONS_DEFAULT_LIMIT,
  PAGE_VERSIONS_MAX_LIMIT,
  type PageVersionReason,
  type PageVersionSnapshotType,
} from '../page-versions.constants';
import type { PageVersionDocument } from '../schemas/page-version.schema';
import { NotebookPageDto, PageHeaderFooterOverrideDto } from './pages.dto';

export class PageVersionSettingsDto {
  @ApiProperty()
  title!: string;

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

  @ApiPropertyOptional({ type: () => PageHeaderFooterOverrideDto })
  headerOverride?: PageHeaderFooterOverrideDto;

  @ApiPropertyOptional({ type: () => PageHeaderFooterOverrideDto })
  footerOverride?: PageHeaderFooterOverrideDto;
}

export class PageVersionSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  notebookId!: string;

  @ApiProperty()
  pageId!: string;

  @ApiProperty({ example: 3 })
  sourceRevision!: number;

  @ApiProperty({ enum: PAGE_VERSION_SNAPSHOT_TYPES })
  snapshotType!: PageVersionSnapshotType;

  @ApiProperty({ enum: PAGE_VERSION_REASONS })
  reason!: PageVersionReason;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: PAGE_VERSION_LABEL_MAX_LENGTH })
  label!: string | null;

  @ApiProperty({ example: 1 })
  documentVersion!: number;

  @ApiProperty({ type: PageVersionSettingsDto })
  settings!: PageVersionSettingsDto;

  @ApiProperty()
  createdAt!: string;
}

export class PageVersionDto extends PageVersionSummaryDto {
  @ApiProperty()
  document!: PageStructuredDocument;
}

export class PageVersionListResponseDto {
  @ApiProperty({ type: [PageVersionSummaryDto] })
  items!: PageVersionSummaryDto[];

  @ApiProperty({ example: 12 })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: PAGE_VERSIONS_DEFAULT_LIMIT })
  limit!: number;

  @ApiProperty({ example: false })
  hasMore!: boolean;
}

export class ListPageVersionsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    default: PAGE_VERSIONS_DEFAULT_LIMIT,
    minimum: 1,
    maximum: PAGE_VERSIONS_MAX_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PAGE_VERSIONS_MAX_LIMIT)
  limit?: number = PAGE_VERSIONS_DEFAULT_LIMIT;
}

export class CreatePageCheckpointDto {
  @ApiProperty({
    example: 'Before restructuring notes',
    maxLength: PAGE_VERSION_LABEL_MAX_LENGTH,
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Checkpoint label cannot be empty.' })
  @MaxLength(PAGE_VERSION_LABEL_MAX_LENGTH, {
    message: `Checkpoint label cannot exceed ${PAGE_VERSION_LABEL_MAX_LENGTH} characters.`,
  })
  label!: string;
}

export class RestorePageVersionDto {
  @ApiProperty({
    example: 4,
    description: 'Expected current server revision for optimistic-concurrency protection',
  })
  @IsInt()
  @Min(1)
  expectedRevision!: number;
}

export class RestorePageVersionResponseDto {
  @ApiProperty({ type: NotebookPageDto })
  page!: NotebookPageDto;

  @ApiProperty({ description: 'ID of the restored historical version' })
  restoredFromVersionId!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'ID of the safety snapshot created before restoration, if not deduplicated',
  })
  preRestoreVersionId!: string | null;
}

export function toPageVersionSummaryDto(doc: PageVersionDocument): PageVersionSummaryDto {
  return {
    id: doc._id.toString(),
    notebookId: doc.notebookId.toString(),
    pageId: doc.pageId.toString(),
    sourceRevision: doc.sourceRevision,
    snapshotType: doc.snapshotType,
    reason: doc.reason ?? (doc.snapshotType === 'named' ? 'checkpoint' : 'auto_edit'),
    label: doc.label ?? null,
    documentVersion: doc.documentVersion ?? 1,
    settings: {
      title: doc.settings.title,
      width: doc.settings.width,
      height: doc.settings.height,
      unit: PAGE_CANONICAL_UNIT,
      orientation: doc.settings.orientation,
      backgroundType: doc.settings.backgroundType,
      backgroundColor: doc.settings.backgroundColor,
      showPageNumber: Boolean(doc.settings.showPageNumber),
      ...(doc.settings.headerOverride ? { headerOverride: doc.settings.headerOverride } : {}),
      ...(doc.settings.footerOverride ? { footerOverride: doc.settings.footerOverride } : {}),
    },
    createdAt: doc.createdAt.toISOString(),
  };
}

export function toPageVersionDto(doc: PageVersionDocument): PageVersionDto {
  return {
    ...toPageVersionSummaryDto(doc),
    document: doc.document,
  };
}
