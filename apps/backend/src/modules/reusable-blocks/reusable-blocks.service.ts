import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { AssetsService } from '../assets/assets.service';
import { extractEmbeddedAssetIds, validatePageDocument } from '../pages/page-document.validator';
import {
  type CreateReusableBlockDto,
  type ListReusableBlocksQueryDto,
  type PaginatedReusableBlocksDto,
  type ReusableBlockDto,
  toReusableBlockDto,
  type UpdateReusableBlockDto,
} from './dto/reusable-blocks.dto';
import {
  REUSABLE_BLOCK_DEFAULT_LIMIT,
  REUSABLE_BLOCK_MAX_CONTENT_BYTES,
  REUSABLE_BLOCK_MAX_LIMIT,
} from './reusable-blocks.constants';
import { ReusableBlock } from './schemas/reusable-block.schema';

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

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class ReusableBlocksService {
  constructor(
    @InjectModel(ReusableBlock.name) private readonly blockModel: Model<ReusableBlock>,
    @Optional() private readonly assetsService?: AssetsService,
  ) {}

  async create(ownerId: string, dto: CreateReusableBlockDto): Promise<ReusableBlockDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const validatedContent = await this.validateBlockContent(ownerId, dto.content);

    const created = await this.blockModel.create({
      ownerId: ownerOid,
      name: dto.name.trim(),
      description: dto.description?.trim() ?? '',
      content: validatedContent,
    });

    return toReusableBlockDto(created);
  }

  async list(
    ownerId: string,
    query: ListReusableBlocksQueryDto,
  ): Promise<PaginatedReusableBlocksDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(
      REUSABLE_BLOCK_MAX_LIMIT,
      Math.max(1, query.limit ?? REUSABLE_BLOCK_DEFAULT_LIMIT),
    );
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = { ownerId: ownerOid };
    if (query.search?.trim()) {
      const pattern = new RegExp(escapeRegex(query.search.trim()), 'i');
      filter.$or = [{ name: pattern }, { description: pattern }];
    }

    const [items, total] = await Promise.all([
      this.blockModel.find(filter).sort({ updatedAt: -1, _id: -1 }).skip(skip).limit(limit).exec(),
      this.blockModel.countDocuments(filter).exec(),
    ]);

    return {
      items: items.map(toReusableBlockDto),
      total,
      page,
      limit,
      hasMore: skip + items.length < total,
    };
  }

  async getById(ownerId: string, blockId: string): Promise<ReusableBlockDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const blockOid = toObjectId(blockId, 'blockId');

    const block = await this.blockModel.findOne({ _id: blockOid, ownerId: ownerOid }).exec();
    if (!block) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Reusable block not found.',
        HttpStatus.NOT_FOUND,
      );
    }
    return toReusableBlockDto(block);
  }

  async update(
    ownerId: string,
    blockId: string,
    dto: UpdateReusableBlockDto,
  ): Promise<ReusableBlockDto> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const blockOid = toObjectId(blockId, 'blockId');

    const updates: Record<string, unknown> = {};
    if (dto.name !== undefined) {
      const trimmed = dto.name.trim();
      if (!trimmed) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Block name cannot be empty.',
          HttpStatus.BAD_REQUEST,
        );
      }
      updates.name = trimmed;
    }
    if (dto.description !== undefined) {
      updates.description = dto.description.trim();
    }
    if (dto.content !== undefined) {
      updates.content = await this.validateBlockContent(ownerId, dto.content);
    }

    const updated = await this.blockModel
      .findOneAndUpdate(
        { _id: blockOid, ownerId: ownerOid },
        Object.keys(updates).length > 0 ? { $set: updates } : {},
        { new: true, runValidators: true },
      )
      .exec();

    if (!updated) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Reusable block not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    return toReusableBlockDto(updated);
  }

  async remove(ownerId: string, blockId: string): Promise<{ message: string; deletedId: string }> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const blockOid = toObjectId(blockId, 'blockId');

    const deleted = await this.blockModel
      .findOneAndDelete({ _id: blockOid, ownerId: ownerOid })
      .exec();
    if (!deleted) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Reusable block not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    return {
      message: 'Reusable block deleted.',
      deletedId: blockOid.toString(),
    };
  }

  private async validateBlockContent(
    ownerId: string,
    content: Record<string, unknown>[],
  ): Promise<Record<string, unknown>[]> {
    if (!Array.isArray(content) || content.length === 0) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Reusable block content must contain at least one node.',
        HttpStatus.BAD_REQUEST,
      );
    }

    let size = 0;
    try {
      size = Buffer.byteLength(JSON.stringify(content), 'utf8');
    } catch {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Reusable block content must be serializable JSON.',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (size > REUSABLE_BLOCK_MAX_CONTENT_BYTES) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        `Reusable block content cannot exceed ${REUSABLE_BLOCK_MAX_CONTENT_BYTES / 1024} KB.`,
        HttpStatus.BAD_REQUEST,
      );
    }

    // Validate through the canonical page-document validator so identical node/mark/attr rules apply.
    const validated = validatePageDocument({ type: 'doc', version: 1, content });
    const assetIds = extractEmbeddedAssetIds(validated);
    if (assetIds.length > 0 && this.assetsService) {
      await this.assetsService.assertAssetsOwned(ownerId, assetIds);
    }

    return validated.content as Record<string, unknown>[];
  }
}
