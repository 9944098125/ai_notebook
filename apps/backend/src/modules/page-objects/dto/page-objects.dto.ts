import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import { PAGE_MAX_DIMENSION_MM } from '../../pages/pages.constants';
import {
  PAGE_OBJECT_INK_TOOLS,
  PAGE_OBJECT_LAYERS,
  PAGE_OBJECT_MAX_ALT_LENGTH,
  PAGE_OBJECT_MAX_CAPTION_LENGTH,
  PAGE_OBJECT_MAX_INK_POINTS,
  PAGE_OBJECT_MAX_OBJECTS_PER_PAGE,
  PAGE_OBJECT_MAX_STROKE_WIDTH_MM,
  PAGE_OBJECT_MIN_SIZE_MM,
  PAGE_OBJECT_MIN_STROKE_WIDTH_MM,
  PAGE_OBJECT_SHADOWS,
  PAGE_OBJECT_SHAPE_KINDS,
  PAGE_OBJECT_TYPES,
  PAGE_OBJECT_Z_ORDER_ACTIONS,
  type PageObjectInkTool,
  type PageObjectLayer,
  type PageObjectShadow,
  type PageObjectShapeKind,
  type PageObjectType,
  type PageObjectZOrderAction,
} from '../page-objects.constants';
import type { PageObjectDocument } from '../schemas/page-object.schema';

const COLOR_REGEX = /^(transparent|#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))$/;

export class PageObjectCropDto {
  @ApiProperty({ minimum: 0, maximum: 100 })
  @IsNumber()
  @Min(0)
  @Max(100)
  x!: number;

  @ApiProperty({ minimum: 0, maximum: 100 })
  @IsNumber()
  @Min(0)
  @Max(100)
  y!: number;

  @ApiProperty({ minimum: 0.1, maximum: 100 })
  @IsNumber()
  @Min(0.1)
  @Max(100)
  width!: number;

  @ApiProperty({ minimum: 0.1, maximum: 100 })
  @IsNumber()
  @Min(0.1)
  @Max(100)
  height!: number;
}

export class PageObjectStyleDto {
  @ApiPropertyOptional({ minimum: 0, maximum: 48, default: 8 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(48)
  borderRadius?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 12, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(12)
  borderWidth?: number;

  @ApiPropertyOptional({ default: 'transparent' })
  @IsOptional()
  @IsString()
  @Matches(COLOR_REGEX, { message: 'Invalid border color format.' })
  borderColor?: string;

  @ApiPropertyOptional({ enum: PAGE_OBJECT_SHADOWS, default: 'none' })
  @IsOptional()
  @IsIn(PAGE_OBJECT_SHADOWS)
  shadow?: PageObjectShadow;
}

export class PageObjectInkPointDto {
  @ApiProperty({ minimum: 0, maximum: PAGE_MAX_DIMENSION_MM })
  @IsNumber()
  @Min(0)
  @Max(PAGE_MAX_DIMENSION_MM)
  xMm!: number;

  @ApiProperty({ minimum: 0, maximum: PAGE_MAX_DIMENSION_MM })
  @IsNumber()
  @Min(0)
  @Max(PAGE_MAX_DIMENSION_MM)
  yMm!: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 1 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  p?: number;

  @ApiPropertyOptional({ minimum: -90, maximum: 90 })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  tx?: number;

  @ApiPropertyOptional({ minimum: -90, maximum: 90 })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  ty?: number;
}

export class PageObjectInkDto {
  @ApiProperty({ enum: PAGE_OBJECT_INK_TOOLS })
  @IsIn(PAGE_OBJECT_INK_TOOLS)
  tool!: PageObjectInkTool;

  @ApiProperty()
  @IsString()
  @Matches(COLOR_REGEX, { message: 'Invalid ink color format.' })
  color!: string;

  @ApiProperty({
    minimum: PAGE_OBJECT_MIN_STROKE_WIDTH_MM,
    maximum: PAGE_OBJECT_MAX_STROKE_WIDTH_MM,
  })
  @IsNumber()
  @Min(PAGE_OBJECT_MIN_STROKE_WIDTH_MM)
  @Max(PAGE_OBJECT_MAX_STROKE_WIDTH_MM)
  strokeWidthMm!: number;

  @ApiProperty({ type: () => [PageObjectInkPointDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(PAGE_OBJECT_MAX_INK_POINTS)
  @ValidateNested({ each: true })
  @Type(() => PageObjectInkPointDto)
  points!: PageObjectInkPointDto[];
}

export class PageObjectShapeDto {
  @ApiProperty({ enum: PAGE_OBJECT_SHAPE_KINDS })
  @IsIn(PAGE_OBJECT_SHAPE_KINDS)
  kind!: PageObjectShapeKind;

  @ApiProperty()
  @IsString()
  @Matches(COLOR_REGEX, { message: 'Invalid shape stroke color format.' })
  strokeColor!: string;

  @ApiProperty({
    minimum: PAGE_OBJECT_MIN_STROKE_WIDTH_MM,
    maximum: PAGE_OBJECT_MAX_STROKE_WIDTH_MM,
  })
  @IsNumber()
  @Min(PAGE_OBJECT_MIN_STROKE_WIDTH_MM)
  @Max(PAGE_OBJECT_MAX_STROKE_WIDTH_MM)
  strokeWidthMm!: number;

  @ApiPropertyOptional({ default: 'transparent' })
  @IsOptional()
  @IsString()
  @Matches(COLOR_REGEX, { message: 'Invalid shape fill color format.' })
  fillColor?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 50, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  cornerRadiusMm?: number;
}

export class PageObjectDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  notebookId!: string;

  @ApiProperty()
  pageId!: string;

  @ApiProperty({ enum: PAGE_OBJECT_TYPES })
  type!: PageObjectType;

  @ApiPropertyOptional({ type: String, nullable: true })
  assetId!: string | null;

  @ApiProperty()
  src!: string;

  @ApiProperty()
  xMm!: number;

  @ApiProperty()
  yMm!: number;

  @ApiProperty()
  widthMm!: number;

  @ApiProperty()
  heightMm!: number;

  @ApiProperty()
  rotation!: number;

  @ApiProperty()
  zIndex!: number;

  @ApiProperty({ enum: PAGE_OBJECT_LAYERS })
  layer!: PageObjectLayer;

  @ApiProperty()
  opacity!: number;

  @ApiProperty()
  flipX!: boolean;

  @ApiProperty()
  flipY!: boolean;

  @ApiProperty()
  aspectLocked!: boolean;

  @ApiPropertyOptional({ type: () => PageObjectCropDto, nullable: true })
  crop!: PageObjectCropDto | null;

  @ApiProperty({ type: () => PageObjectStyleDto })
  style!: {
    borderRadius: number;
    borderWidth: number;
    borderColor: string;
    shadow: PageObjectShadow;
  };

  @ApiPropertyOptional({ type: () => PageObjectInkDto, nullable: true })
  ink!: PageObjectInkDto | null;

  @ApiPropertyOptional({ type: () => PageObjectShapeDto, nullable: true })
  shape!: {
    kind: PageObjectShapeKind;
    strokeColor: string;
    strokeWidthMm: number;
    fillColor: string;
    cornerRadiusMm: number;
  } | null;

  @ApiProperty()
  alt!: string;

  @ApiProperty()
  caption!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  groupId!: string | null;

  @ApiProperty()
  locked!: boolean;

  @ApiProperty()
  revision!: number;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class CreatePageObjectDto {
  @ApiPropertyOptional({ enum: PAGE_OBJECT_TYPES, default: 'image' })
  @IsOptional()
  @IsIn(PAGE_OBJECT_TYPES)
  type?: PageObjectType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  assetId?: string;

  @ApiPropertyOptional({ default: 20, minimum: 0, maximum: PAGE_MAX_DIMENSION_MM })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(PAGE_MAX_DIMENSION_MM)
  xMm?: number;

  @ApiPropertyOptional({ default: 30, minimum: 0, maximum: PAGE_MAX_DIMENSION_MM })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(PAGE_MAX_DIMENSION_MM)
  yMm?: number;

  @ApiPropertyOptional({
    default: 80,
    minimum: PAGE_OBJECT_MIN_SIZE_MM,
    maximum: PAGE_MAX_DIMENSION_MM,
  })
  @IsOptional()
  @IsNumber()
  @Min(PAGE_OBJECT_MIN_SIZE_MM)
  @Max(PAGE_MAX_DIMENSION_MM)
  widthMm?: number;

  @ApiPropertyOptional({
    default: 60,
    minimum: PAGE_OBJECT_MIN_SIZE_MM,
    maximum: PAGE_MAX_DIMENSION_MM,
  })
  @IsOptional()
  @IsNumber()
  @Min(PAGE_OBJECT_MIN_SIZE_MM)
  @Max(PAGE_MAX_DIMENSION_MM)
  heightMm?: number;

  @ApiPropertyOptional({ minimum: -360, maximum: 360 })
  @IsOptional()
  @IsNumber()
  @Min(-360)
  @Max(360)
  rotation?: number;

  @ApiPropertyOptional({ enum: PAGE_OBJECT_LAYERS, default: 'above' })
  @IsOptional()
  @IsIn(PAGE_OBJECT_LAYERS)
  layer?: PageObjectLayer;

  @ApiPropertyOptional({ minimum: 0.05, maximum: 1 })
  @IsOptional()
  @IsNumber()
  @Min(0.05)
  @Max(1)
  opacity?: number;

  @ApiPropertyOptional({ type: () => PageObjectInkDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageObjectInkDto)
  ink?: PageObjectInkDto;

  @ApiPropertyOptional({ type: () => PageObjectShapeDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageObjectShapeDto)
  shape?: PageObjectShapeDto;

  @ApiPropertyOptional({ maxLength: PAGE_OBJECT_MAX_ALT_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_OBJECT_MAX_ALT_LENGTH)
  alt?: string;

  @ApiPropertyOptional({ maxLength: PAGE_OBJECT_MAX_CAPTION_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_OBJECT_MAX_CAPTION_LENGTH)
  caption?: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  groupId?: string | null;
}

export class UpdatePageObjectDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  assetId?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: PAGE_MAX_DIMENSION_MM })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(PAGE_MAX_DIMENSION_MM)
  xMm?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: PAGE_MAX_DIMENSION_MM })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(PAGE_MAX_DIMENSION_MM)
  yMm?: number;

  @ApiPropertyOptional({ minimum: PAGE_OBJECT_MIN_SIZE_MM, maximum: PAGE_MAX_DIMENSION_MM })
  @IsOptional()
  @IsNumber()
  @Min(PAGE_OBJECT_MIN_SIZE_MM)
  @Max(PAGE_MAX_DIMENSION_MM)
  widthMm?: number;

  @ApiPropertyOptional({ minimum: PAGE_OBJECT_MIN_SIZE_MM, maximum: PAGE_MAX_DIMENSION_MM })
  @IsOptional()
  @IsNumber()
  @Min(PAGE_OBJECT_MIN_SIZE_MM)
  @Max(PAGE_MAX_DIMENSION_MM)
  heightMm?: number;

  @ApiPropertyOptional({ minimum: -360, maximum: 360 })
  @IsOptional()
  @IsNumber()
  @Min(-360)
  @Max(360)
  rotation?: number;

  @ApiPropertyOptional({ minimum: -1000, maximum: 10000 })
  @IsOptional()
  @IsInt()
  @Min(-1000)
  @Max(10000)
  zIndex?: number;

  @ApiPropertyOptional({ enum: PAGE_OBJECT_LAYERS })
  @IsOptional()
  @IsIn(PAGE_OBJECT_LAYERS)
  layer?: PageObjectLayer;

  @ApiPropertyOptional({ minimum: 0.05, maximum: 1 })
  @IsOptional()
  @IsNumber()
  @Min(0.05)
  @Max(1)
  opacity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  flipX?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  flipY?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aspectLocked?: boolean;

  @ApiPropertyOptional({ type: () => PageObjectCropDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageObjectCropDto)
  crop?: PageObjectCropDto | null;

  @ApiPropertyOptional({ type: () => PageObjectStyleDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageObjectStyleDto)
  style?: PageObjectStyleDto;

  @ApiPropertyOptional({ type: () => PageObjectInkDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageObjectInkDto)
  ink?: PageObjectInkDto;

  @ApiPropertyOptional({ type: () => PageObjectShapeDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageObjectShapeDto)
  shape?: PageObjectShapeDto;

  @ApiPropertyOptional({ maxLength: PAGE_OBJECT_MAX_ALT_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_OBJECT_MAX_ALT_LENGTH)
  alt?: string;

  @ApiPropertyOptional({ maxLength: PAGE_OBJECT_MAX_CAPTION_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_OBJECT_MAX_CAPTION_LENGTH)
  caption?: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  groupId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  locked?: boolean;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  expectedRevision?: number;
}

export class SyncPageObjectItemDto {
  @ApiPropertyOptional({ description: 'Optional 24-hex ObjectId to preserve across saves' })
  @IsOptional()
  @IsMongoId()
  id?: string;

  @ApiProperty({ enum: PAGE_OBJECT_TYPES })
  @IsIn(PAGE_OBJECT_TYPES)
  type!: PageObjectType;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsMongoId()
  assetId?: string | null;

  @ApiProperty({ minimum: 0, maximum: PAGE_MAX_DIMENSION_MM })
  @IsNumber()
  @Min(0)
  @Max(PAGE_MAX_DIMENSION_MM)
  xMm!: number;

  @ApiProperty({ minimum: 0, maximum: PAGE_MAX_DIMENSION_MM })
  @IsNumber()
  @Min(0)
  @Max(PAGE_MAX_DIMENSION_MM)
  yMm!: number;

  @ApiProperty({ minimum: PAGE_OBJECT_MIN_SIZE_MM, maximum: PAGE_MAX_DIMENSION_MM })
  @IsNumber()
  @Min(PAGE_OBJECT_MIN_SIZE_MM)
  @Max(PAGE_MAX_DIMENSION_MM)
  widthMm!: number;

  @ApiProperty({ minimum: PAGE_OBJECT_MIN_SIZE_MM, maximum: PAGE_MAX_DIMENSION_MM })
  @IsNumber()
  @Min(PAGE_OBJECT_MIN_SIZE_MM)
  @Max(PAGE_MAX_DIMENSION_MM)
  heightMm!: number;

  @ApiPropertyOptional({ minimum: -360, maximum: 360 })
  @IsOptional()
  @IsNumber()
  @Min(-360)
  @Max(360)
  rotation?: number;

  @ApiPropertyOptional({ minimum: -1000, maximum: 10000 })
  @IsOptional()
  @IsInt()
  @Min(-1000)
  @Max(10000)
  zIndex?: number;

  @ApiPropertyOptional({ enum: PAGE_OBJECT_LAYERS })
  @IsOptional()
  @IsIn(PAGE_OBJECT_LAYERS)
  layer?: PageObjectLayer;

  @ApiPropertyOptional({ minimum: 0.05, maximum: 1 })
  @IsOptional()
  @IsNumber()
  @Min(0.05)
  @Max(1)
  opacity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  flipX?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  flipY?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aspectLocked?: boolean;

  @ApiPropertyOptional({ type: () => PageObjectCropDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageObjectCropDto)
  crop?: PageObjectCropDto | null;

  @ApiPropertyOptional({ type: () => PageObjectStyleDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageObjectStyleDto)
  style?: PageObjectStyleDto;

  @ApiPropertyOptional({ type: () => PageObjectInkDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageObjectInkDto)
  ink?: PageObjectInkDto | null;

  @ApiPropertyOptional({ type: () => PageObjectShapeDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => PageObjectShapeDto)
  shape?: PageObjectShapeDto | null;

  @ApiPropertyOptional({ maxLength: PAGE_OBJECT_MAX_ALT_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_OBJECT_MAX_ALT_LENGTH)
  alt?: string;

  @ApiPropertyOptional({ maxLength: PAGE_OBJECT_MAX_CAPTION_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_OBJECT_MAX_CAPTION_LENGTH)
  caption?: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  groupId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  locked?: boolean;
}

export class SyncPageObjectsDto {
  @ApiProperty({ type: () => [SyncPageObjectItemDto] })
  @IsArray()
  @ArrayMaxSize(PAGE_OBJECT_MAX_OBJECTS_PER_PAGE)
  @ValidateNested({ each: true })
  @Type(() => SyncPageObjectItemDto)
  objects!: SyncPageObjectItemDto[];

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedCanvasRevision!: number;
}

export class SyncPageObjectsResponseDto {
  @ApiProperty()
  canvasRevision!: number;

  @ApiProperty({ type: () => [PageObjectDto] })
  objects!: PageObjectDto[];
}

export class ZOrderPageObjectDto {
  @ApiProperty()
  @IsMongoId()
  objectId!: string;

  @ApiProperty({ enum: PAGE_OBJECT_Z_ORDER_ACTIONS })
  @IsIn(PAGE_OBJECT_Z_ORDER_ACTIONS)
  action!: PageObjectZOrderAction;
}

export function toPageObjectDto(doc: PageObjectDocument): PageObjectDto {
  return {
    id: doc._id.toString(),
    notebookId: doc.notebookId.toString(),
    pageId: doc.pageId.toString(),
    type: doc.type,
    assetId: doc.assetId ? doc.assetId.toString() : null,
    src: doc.src ?? '',
    xMm: doc.xMm,
    yMm: doc.yMm,
    widthMm: doc.widthMm,
    heightMm: doc.heightMm,
    rotation: doc.rotation ?? 0,
    zIndex: doc.zIndex ?? 1,
    layer: doc.layer ?? 'above',
    opacity: doc.opacity ?? 1,
    flipX: Boolean(doc.flipX),
    flipY: Boolean(doc.flipY),
    aspectLocked: doc.aspectLocked ?? true,
    crop: doc.crop
      ? { x: doc.crop.x, y: doc.crop.y, width: doc.crop.width, height: doc.crop.height }
      : null,
    style: {
      borderRadius: doc.style?.borderRadius ?? 8,
      borderWidth: doc.style?.borderWidth ?? 0,
      borderColor: doc.style?.borderColor ?? 'transparent',
      shadow: doc.style?.shadow ?? 'none',
    },
    ink: doc.ink
      ? {
          tool: doc.ink.tool,
          color: doc.ink.color,
          strokeWidthMm: doc.ink.strokeWidthMm,
          points: doc.ink.points.map((pt) => ({
            xMm: pt.xMm,
            yMm: pt.yMm,
            ...(pt.p !== undefined ? { p: pt.p } : {}),
            ...(pt.tx !== undefined ? { tx: pt.tx } : {}),
            ...(pt.ty !== undefined ? { ty: pt.ty } : {}),
          })),
        }
      : null,
    shape: doc.shape
      ? {
          kind: doc.shape.kind,
          strokeColor: doc.shape.strokeColor,
          strokeWidthMm: doc.shape.strokeWidthMm,
          fillColor: doc.shape.fillColor ?? 'transparent',
          cornerRadiusMm: doc.shape.cornerRadiusMm ?? 0,
        }
      : null,
    alt: doc.alt ?? '',
    caption: doc.caption ?? '',
    groupId: doc.groupId ?? null,
    locked: Boolean(doc.locked),
    revision: doc.revision ?? 1,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
