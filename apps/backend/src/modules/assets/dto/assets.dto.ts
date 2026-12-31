import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

import {
  ASSET_LIST_DEFAULT_LIMIT,
  ASSET_LIST_MAX_LIMIT,
  ASSET_PROVIDERS,
  ASSET_RESOURCE_TYPES,
  ASSET_STATUSES,
  ASSET_UPLOAD_CONTEXTS,
  type AssetProvider,
  type AssetResourceType,
  type AssetStatus,
  type AssetUploadContext,
} from '../assets.constants';
import type { AssetDocument } from '../schemas/asset.schema';

export class AssetDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: ASSET_PROVIDERS })
  provider!: AssetProvider;

  @ApiProperty()
  publicId!: string;

  @ApiProperty()
  secureUrl!: string;

  @ApiProperty({ description: 'Cloudinary delivery URL optimized with f_auto,q_auto' })
  optimizedUrl!: string;

  @ApiProperty({ description: 'Cloudinary thumbnail URL preset (w_320,c_limit,f_auto,q_auto)' })
  thumbnailUrl!: string;

  @ApiProperty({ enum: ASSET_RESOURCE_TYPES })
  resourceType!: AssetResourceType;

  @ApiPropertyOptional({ type: String, nullable: true })
  format!: string | null;

  @ApiProperty()
  mimeType!: string;

  @ApiProperty()
  fileSize!: number;

  @ApiPropertyOptional({ type: Number, nullable: true })
  width!: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  height!: number | null;

  @ApiProperty()
  sha256!: string;

  @ApiProperty()
  refCount!: number;

  @ApiProperty({ enum: ASSET_STATUSES })
  status!: AssetStatus;

  @ApiPropertyOptional({ type: String, nullable: true })
  lastReferencedAt!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  orphanedAt!: string | null;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class PaginatedAssetsDto {
  @ApiProperty({ type: [AssetDto] })
  items!: AssetDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty()
  hasMore!: boolean;
}

export class ListAssetsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    default: ASSET_LIST_DEFAULT_LIMIT,
    minimum: 1,
    maximum: ASSET_LIST_MAX_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(ASSET_LIST_MAX_LIMIT)
  limit?: number = ASSET_LIST_DEFAULT_LIMIT;

  @ApiPropertyOptional({ enum: ASSET_RESOURCE_TYPES })
  @IsOptional()
  @IsIn(ASSET_RESOURCE_TYPES)
  resourceType?: AssetResourceType;

  @ApiPropertyOptional({ enum: ASSET_STATUSES })
  @IsOptional()
  @IsIn(ASSET_STATUSES)
  status?: AssetStatus;
}

export class UploadAssetQueryDto {
  @ApiPropertyOptional({ enum: ASSET_UPLOAD_CONTEXTS, default: 'general' })
  @IsOptional()
  @IsIn(ASSET_UPLOAD_CONTEXTS)
  context?: AssetUploadContext = 'general';
}

export function buildOptimizedDeliveryUrl(secureUrl: string, transform: string): string {
  const marker = '/image/upload/';
  const idx = secureUrl.indexOf(marker);
  if (idx === -1) return secureUrl;
  const prefix = secureUrl.slice(0, idx + marker.length);
  const rest = secureUrl.slice(idx + marker.length);
  // Avoid double-injecting if transformations are already present in the path.
  if (/^(?:c_|w_|h_|g_|f_|q_)/.test(rest)) {
    return secureUrl;
  }
  return `${prefix}${transform}/${rest}`;
}

export function toAssetDto(doc: AssetDocument): AssetDto {
  return {
    id: doc._id.toString(),
    provider: doc.provider,
    publicId: doc.publicId,
    secureUrl: doc.secureUrl,
    optimizedUrl: buildOptimizedDeliveryUrl(doc.secureUrl, 'f_auto,q_auto'),
    thumbnailUrl: buildOptimizedDeliveryUrl(doc.secureUrl, 'c_limit,w_320,f_auto,q_auto'),
    resourceType: doc.resourceType,
    format: doc.format ?? null,
    mimeType: doc.mimeType,
    fileSize: doc.fileSize,
    width: doc.width ?? null,
    height: doc.height ?? null,
    sha256: doc.sha256,
    refCount: doc.refCount,
    status: doc.status,
    lastReferencedAt: doc.lastReferencedAt ? doc.lastReferencedAt.toISOString() : null,
    orphanedAt: doc.orphanedAt ? doc.orphanedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
