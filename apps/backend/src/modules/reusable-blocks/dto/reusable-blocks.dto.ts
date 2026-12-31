import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import {
  REUSABLE_BLOCK_DEFAULT_LIMIT,
  REUSABLE_BLOCK_DESCRIPTION_MAX_LENGTH,
  REUSABLE_BLOCK_MAX_LIMIT,
  REUSABLE_BLOCK_NAME_MAX_LENGTH,
} from '../reusable-blocks.constants';
import type { ReusableBlockDocument } from '../schemas/reusable-block.schema';

export class ReusableBlockDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty({ type: [Object] })
  content!: Record<string, unknown>[];

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class PaginatedReusableBlocksDto {
  @ApiProperty({ type: [ReusableBlockDto] })
  items!: ReusableBlockDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty()
  hasMore!: boolean;
}

export class ListReusableBlocksQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    default: REUSABLE_BLOCK_DEFAULT_LIMIT,
    minimum: 1,
    maximum: REUSABLE_BLOCK_MAX_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(REUSABLE_BLOCK_MAX_LIMIT)
  limit?: number = REUSABLE_BLOCK_DEFAULT_LIMIT;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;
}

export class CreateReusableBlockDto {
  @ApiProperty({ maxLength: REUSABLE_BLOCK_NAME_MAX_LENGTH })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Block name is required.' })
  @MaxLength(REUSABLE_BLOCK_NAME_MAX_LENGTH)
  name!: string;

  @ApiPropertyOptional({ maxLength: REUSABLE_BLOCK_DESCRIPTION_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(REUSABLE_BLOCK_DESCRIPTION_MAX_LENGTH)
  description?: string;

  @ApiProperty({ type: [Object], description: 'Array of validated Tiptap block nodes' })
  @IsArray()
  @ArrayMinSize(1)
  content!: Record<string, unknown>[];
}

export class UpdateReusableBlockDto {
  @ApiPropertyOptional({ maxLength: REUSABLE_BLOCK_NAME_MAX_LENGTH })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Block name cannot be empty.' })
  @MaxLength(REUSABLE_BLOCK_NAME_MAX_LENGTH)
  name?: string;

  @ApiPropertyOptional({ maxLength: REUSABLE_BLOCK_DESCRIPTION_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(REUSABLE_BLOCK_DESCRIPTION_MAX_LENGTH)
  description?: string;

  @ApiPropertyOptional({ type: [Object] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  content?: Record<string, unknown>[];
}

export function toReusableBlockDto(doc: ReusableBlockDocument): ReusableBlockDto {
  return {
    id: doc._id.toString(),
    name: doc.name,
    description: doc.description ?? '',
    content: doc.content,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
