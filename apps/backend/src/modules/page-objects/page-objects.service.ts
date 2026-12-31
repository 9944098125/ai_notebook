import { HttpStatus, Inject, Injectable, Optional, forwardRef } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { type ClientSession, type Connection, type Model, Types } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { AssetsService } from '../assets/assets.service';
import { NotebookPage } from '../pages/schemas/notebook-page.schema';
import { SearchIndexingService } from '../search/search-indexing.service';
import {
  type CreatePageObjectDto,
  type PageObjectCropDto,
  type PageObjectDto,
  type PageObjectInkDto,
  type PageObjectShapeDto,
  type SyncPageObjectsDto,
  type SyncPageObjectsResponseDto,
  toPageObjectDto,
  type UpdatePageObjectDto,
  type ZOrderPageObjectDto,
} from './dto/page-objects.dto';
import {
  PAGE_OBJECT_IMAGE_MIN_SIZE_MM,
  PAGE_OBJECT_MAX_OBJECTS_PER_PAGE,
  type PageObjectInkTool,
  type PageObjectLayer,
  type PageObjectShadow,
  type PageObjectShapeKind,
  type PageObjectType,
} from './page-objects.constants';
import { PageObject } from './schemas/page-object.schema';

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

function roundMm(value: number): number {
  return Math.round(value * 100) / 100;
}

function isTransactionUnsupportedError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return (
    message.includes('Transaction numbers are only allowed') ||
    message.includes('does not support transactions')
  );
}

function validateCropBounds(crop: PageObjectCropDto): PageObjectCropDto {
  if (crop.x + crop.width > 100.01 || crop.y + crop.height > 100.01) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      'Crop region exceeds image boundaries (0–100%).',
      HttpStatus.BAD_REQUEST,
    );
  }
  return {
    x: roundMm(crop.x),
    y: roundMm(crop.y),
    width: roundMm(crop.width),
    height: roundMm(crop.height),
  };
}

function normalizeInkPayload(ink: PageObjectInkDto) {
  if (!Array.isArray(ink.points) || ink.points.length === 0) {
    throw new AppException(
      ApiErrorCode.VALIDATION_ERROR,
      'Ink stroke must contain at least one point.',
      HttpStatus.BAD_REQUEST,
    );
  }
  return {
    tool: ink.tool as PageObjectInkTool,
    color: ink.color.trim(),
    strokeWidthMm: roundMm(ink.strokeWidthMm),
    points: ink.points.map((pt) => ({
      xMm: roundMm(pt.xMm),
      yMm: roundMm(pt.yMm),
      ...(pt.p !== undefined ? { p: Math.round(pt.p * 1000) / 1000 } : {}),
      ...(pt.tx !== undefined ? { tx: roundMm(pt.tx) } : {}),
      ...(pt.ty !== undefined ? { ty: roundMm(pt.ty) } : {}),
    })),
  };
}

function normalizeShapePayload(shape: PageObjectShapeDto) {
  return {
    kind: shape.kind as PageObjectShapeKind,
    strokeColor: shape.strokeColor.trim(),
    strokeWidthMm: roundMm(shape.strokeWidthMm),
    fillColor: (shape.fillColor ?? 'transparent').trim(),
    cornerRadiusMm: roundMm(shape.cornerRadiusMm ?? 0),
  };
}

export interface PageObjectSnapshotRecord {
  objectId: string;
  type: PageObjectType;
  assetId: string | null;
  src: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  rotation: number;
  zIndex: number;
  layer: PageObjectLayer;
  opacity: number;
  flipX: boolean;
  flipY: boolean;
  aspectLocked: boolean;
  crop: PageObjectCropDto | null;
  style: {
    borderRadius: number;
    borderWidth: number;
    borderColor: string;
    shadow: PageObjectShadow;
  };
  ink: PageObjectInkDto | null;
  shape: {
    kind: PageObjectShapeKind;
    strokeColor: string;
    strokeWidthMm: number;
    fillColor: string;
    cornerRadiusMm: number;
  } | null;
  alt: string;
  caption: string;
  groupId: string | null;
  locked: boolean;
}

@Injectable()
export class PageObjectsService {
  constructor(
    @InjectModel(PageObject.name) private readonly objectModel: Model<PageObject>,
    @InjectModel(NotebookPage.name) private readonly pageModel: Model<NotebookPage>,
    @InjectConnection() private readonly connection?: Connection,
    @Optional() private readonly assetsService?: AssetsService,
    @Optional()
    @Inject(forwardRef(() => SearchIndexingService))
    private readonly searchIndexingService?: SearchIndexingService,
  ) {}

  async listForPage(ownerId: string, notebookId: string, pageId: string): Promise<PageObjectDto[]> {
    const { ownerOid, notebookOid, pageOid } = await this.assertOwnedPage(
      ownerId,
      notebookId,
      pageId,
    );
    const items = await this.objectModel
      .find({ ownerId: ownerOid, notebookId: notebookOid, pageId: pageOid })
      .sort({ zIndex: 1, createdAt: 1, _id: 1 })
      .exec();
    return items.map(toPageObjectDto);
  }

  async create(
    ownerId: string,
    notebookId: string,
    pageId: string,
    dto: CreatePageObjectDto,
  ): Promise<PageObjectDto> {
    const { ownerOid, notebookOid, pageOid, page } = await this.assertOwnedPage(
      ownerId,
      notebookId,
      pageId,
    );

    const existingCount = await this.objectModel
      .countDocuments({ ownerId: ownerOid, pageId: pageOid })
      .exec();
    if (existingCount >= PAGE_OBJECT_MAX_OBJECTS_PER_PAGE) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        `A page cannot exceed ${PAGE_OBJECT_MAX_OBJECTS_PER_PAGE} positioned objects.`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const type: PageObjectType = dto.type ?? 'image';
    let resolvedAssetId: Types.ObjectId | null = null;
    let resolvedSrc = '';
    let resolvedInk = null;
    let resolvedShape = null;

    if (type === 'image') {
      if (!dto.assetId) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'assetId is required for image objects.',
          HttpStatus.BAD_REQUEST,
        );
      }
      const asset = await this.resolveOwnedAsset(ownerId, dto.assetId);
      resolvedAssetId = toObjectId(asset.id, 'assetId');
      resolvedSrc = asset.secureUrl;
    } else if (type === 'ink') {
      if (!dto.ink) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'ink payload is required for ink objects.',
          HttpStatus.BAD_REQUEST,
        );
      }
      resolvedInk = normalizeInkPayload(dto.ink);
    } else if (type === 'shape') {
      if (!dto.shape) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'shape payload is required for shape objects.',
          HttpStatus.BAD_REQUEST,
        );
      }
      resolvedShape = normalizeShapePayload(dto.shape);
    }

    const topObj = await this.objectModel
      .findOne({ ownerId: ownerOid, pageId: pageOid })
      .sort({ zIndex: -1 })
      .select('zIndex')
      .lean()
      .exec();
    const nextZIndex = (topObj?.zIndex ?? 0) + 1;

    const minSize = type === 'image' ? PAGE_OBJECT_IMAGE_MIN_SIZE_MM : 0.5;
    const widthMm = roundMm(Math.max(minSize, Math.min(dto.widthMm ?? 80, page.width)));
    const heightMm = roundMm(Math.max(minSize, Math.min(dto.heightMm ?? 60, page.height)));
    const xMm = roundMm(Math.max(0, Math.min(dto.xMm ?? 20, Math.max(0, page.width - widthMm))));
    const yMm = roundMm(Math.max(0, Math.min(dto.yMm ?? 30, Math.max(0, page.height - heightMm))));

    const created = await this.objectModel.create({
      ownerId: ownerOid,
      notebookId: notebookOid,
      pageId: pageOid,
      type,
      assetId: resolvedAssetId,
      src: resolvedSrc,
      xMm,
      yMm,
      widthMm,
      heightMm,
      rotation: roundMm(dto.rotation ?? 0),
      zIndex: nextZIndex,
      layer: dto.layer ?? 'above',
      opacity: dto.opacity ?? 1,
      flipX: false,
      flipY: false,
      aspectLocked: type === 'image',
      crop: null,
      style: {
        borderRadius: 8,
        borderWidth: 0,
        borderColor: 'transparent',
        shadow: 'none',
      },
      ink: resolvedInk,
      shape: resolvedShape,
      alt: dto.alt?.trim() ?? '',
      caption: dto.caption?.trim() ?? '',
      groupId: dto.groupId ?? null,
      locked: false,
      revision: 1,
    });

    if (resolvedAssetId) {
      await this.assetsService?.addReference(ownerOid, resolvedAssetId).catch(() => undefined);
    }
    await this.searchIndexingService?.syncPage(pageOid.toString());
    return toPageObjectDto(created);
  }

  async syncPageObjects(
    ownerId: string,
    notebookId: string,
    pageId: string,
    dto: SyncPageObjectsDto,
  ): Promise<SyncPageObjectsResponseDto> {
    const { ownerOid, notebookOid, pageOid, page } = await this.assertOwnedPage(
      ownerId,
      notebookId,
      pageId,
    );

    const expectedCanvasRevision = dto.expectedCanvasRevision;
    const assetIds = Array.from(
      new Set(
        dto.objects
          .filter((item) => item.type === 'image')
          .map((item) => item.assetId)
          .filter((id): id is string => typeof id === 'string' && id.length > 0),
      ),
    );

    const assetUrlById = new Map<string, string>();
    for (const id of assetIds) {
      const asset = await this.resolveOwnedAsset(ownerId, id);
      assetUrlById.set(asset.id, asset.secureUrl);
    }

    const preparedDocs = dto.objects.map((item, idx) => {
      if (item.type === 'image') {
        if (!item.assetId || !assetUrlById.has(item.assetId)) {
          throw new AppException(
            ApiErrorCode.VALIDATION_ERROR,
            'Image objects require a valid owned assetId.',
            HttpStatus.BAD_REQUEST,
          );
        }
      } else if (item.type === 'ink' && !item.ink) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Ink objects require a valid ink payload.',
          HttpStatus.BAD_REQUEST,
        );
      } else if (item.type === 'shape' && !item.shape) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Shape objects require a valid shape payload.',
          HttpStatus.BAD_REQUEST,
        );
      }

      const minSize = item.type === 'image' ? PAGE_OBJECT_IMAGE_MIN_SIZE_MM : 0.5;
      const widthMm = roundMm(Math.max(minSize, Math.min(item.widthMm, page.width)));
      const heightMm = roundMm(Math.max(minSize, Math.min(item.heightMm, page.height)));
      const xMm = roundMm(Math.max(0, Math.min(item.xMm, Math.max(0, page.width - widthMm))));
      const yMm = roundMm(Math.max(0, Math.min(item.yMm, Math.max(0, page.height - heightMm))));

      return {
        _id:
          item.id && Types.ObjectId.isValid(item.id)
            ? new Types.ObjectId(item.id)
            : new Types.ObjectId(),
        ownerId: ownerOid,
        notebookId: notebookOid,
        pageId: pageOid,
        type: item.type,
        assetId: item.type === 'image' && item.assetId ? new Types.ObjectId(item.assetId) : null,
        src: item.type === 'image' && item.assetId ? (assetUrlById.get(item.assetId) ?? '') : '',
        xMm,
        yMm,
        widthMm,
        heightMm,
        rotation: roundMm(item.rotation ?? 0),
        zIndex: item.zIndex ?? idx + 1,
        layer: item.layer ?? 'above',
        opacity: item.opacity ?? 1,
        flipX: Boolean(item.flipX),
        flipY: Boolean(item.flipY),
        aspectLocked: item.aspectLocked ?? item.type === 'image',
        crop: item.crop ? validateCropBounds(item.crop) : null,
        style: {
          borderRadius: item.style?.borderRadius ?? 8,
          borderWidth: item.style?.borderWidth ?? 0,
          borderColor: item.style?.borderColor ?? 'transparent',
          shadow: item.style?.shadow ?? 'none',
        },
        ink: item.type === 'ink' && item.ink ? normalizeInkPayload(item.ink) : null,
        shape: item.type === 'shape' && item.shape ? normalizeShapePayload(item.shape) : null,
        alt: item.alt?.trim() ?? '',
        caption: item.caption?.trim() ?? '',
        groupId: item.groupId ?? null,
        locked: Boolean(item.locked),
        revision: 1,
      };
    });

    const revisionFilter: Record<string, unknown> = {
      _id: pageOid,
      ownerId: ownerOid,
      notebookId: notebookOid,
      ...(expectedCanvasRevision === 1
        ? { $or: [{ canvasRevision: 1 }, { canvasRevision: { $exists: false } }] }
        : { canvasRevision: expectedCanvasRevision }),
    };

    const executeSync = async (session?: ClientSession): Promise<SyncPageObjectsResponseDto> => {
      const updatedPage = await this.pageModel
        .findOneAndUpdate(
          revisionFilter,
          { $set: { canvasRevision: expectedCanvasRevision + 1 } },
          { new: true, ...(session ? { session } : {}) },
        )
        .exec();

      if (!updatedPage) {
        const latest = await this.pageModel
          .findOne({ _id: pageOid, ownerId: ownerOid, notebookId: notebookOid })
          .select('canvasRevision')
          .lean()
          .exec();
        const serverObjects = await this.objectModel
          .find({ ownerId: ownerOid, notebookId: notebookOid, pageId: pageOid })
          .sort({ zIndex: 1, createdAt: 1, _id: 1 })
          .exec();

        throw new AppException(
          ApiErrorCode.CONFLICT,
          'Canvas objects were updated in another session. Review the conflict before overwriting.',
          HttpStatus.CONFLICT,
          'Conflict',
          {
            conflictType: 'CANVAS_REVISION_CONFLICT',
            pageId: pageOid.toString(),
            expectedCanvasRevision,
            currentCanvasRevision: latest?.canvasRevision ?? 1,
            serverObjects: serverObjects.map(toPageObjectDto),
          },
        );
      }

      const delOp = this.objectModel.deleteMany({
        ownerId: ownerOid,
        notebookId: notebookOid,
        pageId: pageOid,
      });
      if (session) delOp.session(session);
      await delOp.exec();

      const inserted =
        preparedDocs.length > 0
          ? await this.objectModel.insertMany(preparedDocs, session ? { session } : {})
          : [];

      return {
        canvasRevision: updatedPage.canvasRevision ?? expectedCanvasRevision + 1,
        objects: inserted.map((doc) => toPageObjectDto(doc as never)),
      };
    };

    let result: SyncPageObjectsResponseDto;
    const session = this.connection ? await this.connection.startSession().catch(() => null) : null;
    if (session) {
      try {
        let txResult: SyncPageObjectsResponseDto | null = null;
        await session.withTransaction(async () => {
          txResult = await executeSync(session);
        });
        result = txResult as unknown as SyncPageObjectsResponseDto;
      } catch (error: unknown) {
        if (error instanceof AppException) throw error;
        if (isTransactionUnsupportedError(error)) {
          result = await executeSync();
        } else {
          throw error;
        }
      } finally {
        await session.endSession();
      }
    } else {
      result = await executeSync();
    }

    await this.assetsService?.recalculateReferenceCounts(ownerOid).catch(() => undefined);
    await this.searchIndexingService?.syncPage(pageOid.toString());
    return result;
  }

  async update(
    ownerId: string,
    notebookId: string,
    pageId: string,
    objectId: string,
    dto: UpdatePageObjectDto,
  ): Promise<PageObjectDto> {
    const { ownerOid, notebookOid, pageOid, page } = await this.assertOwnedPage(
      ownerId,
      notebookId,
      pageId,
    );
    const objOid = toObjectId(objectId, 'objectId');

    const existing = await this.objectModel
      .findOne({ _id: objOid, ownerId: ownerOid, notebookId: notebookOid, pageId: pageOid })
      .exec();
    if (!existing) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Page object not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    const updates: Record<string, unknown> = {};
    let previousAssetId: Types.ObjectId | null = null;
    let nextAssetId: string | null = null;

    if (
      existing.type === 'image' &&
      dto.assetId !== undefined &&
      dto.assetId !== existing.assetId?.toString()
    ) {
      const asset = await this.resolveOwnedAsset(ownerId, dto.assetId);
      previousAssetId = existing.assetId;
      nextAssetId = asset.id;
      updates.assetId = toObjectId(asset.id, 'assetId');
      updates.src = asset.secureUrl;
    }

    const minSize = existing.type === 'image' ? PAGE_OBJECT_IMAGE_MIN_SIZE_MM : 0.5;
    const nextWidth =
      dto.widthMm !== undefined
        ? roundMm(Math.max(minSize, Math.min(dto.widthMm, page.width)))
        : existing.widthMm;
    const nextHeight =
      dto.heightMm !== undefined
        ? roundMm(Math.max(minSize, Math.min(dto.heightMm, page.height)))
        : existing.heightMm;

    if (dto.widthMm !== undefined) updates.widthMm = nextWidth;
    if (dto.heightMm !== undefined) updates.heightMm = nextHeight;
    if (dto.xMm !== undefined) {
      updates.xMm = roundMm(Math.max(0, Math.min(dto.xMm, Math.max(0, page.width - nextWidth))));
    }
    if (dto.yMm !== undefined) {
      updates.yMm = roundMm(Math.max(0, Math.min(dto.yMm, Math.max(0, page.height - nextHeight))));
    }
    if (dto.rotation !== undefined) updates.rotation = roundMm(dto.rotation);
    if (dto.zIndex !== undefined) updates.zIndex = dto.zIndex;
    if (dto.layer !== undefined) updates.layer = dto.layer;
    if (dto.opacity !== undefined) updates.opacity = dto.opacity;
    if (dto.flipX !== undefined) updates.flipX = dto.flipX;
    if (dto.flipY !== undefined) updates.flipY = dto.flipY;
    if (dto.aspectLocked !== undefined) updates.aspectLocked = dto.aspectLocked;
    if (dto.crop !== undefined) {
      updates.crop = dto.crop ? validateCropBounds(dto.crop) : null;
    }
    if (dto.style !== undefined) {
      updates.style = {
        borderRadius: dto.style.borderRadius ?? existing.style?.borderRadius ?? 8,
        borderWidth: dto.style.borderWidth ?? existing.style?.borderWidth ?? 0,
        borderColor: dto.style.borderColor ?? existing.style?.borderColor ?? 'transparent',
        shadow: dto.style.shadow ?? existing.style?.shadow ?? 'none',
      };
    }
    if (dto.ink !== undefined && existing.type === 'ink') {
      updates.ink = normalizeInkPayload(dto.ink);
    }
    if (dto.shape !== undefined && existing.type === 'shape') {
      updates.shape = normalizeShapePayload(dto.shape);
    }
    if (dto.alt !== undefined) updates.alt = dto.alt.trim();
    if (dto.caption !== undefined) updates.caption = dto.caption.trim();
    if (dto.groupId !== undefined) updates.groupId = dto.groupId;
    if (dto.locked !== undefined) updates.locked = dto.locked;

    if (Object.keys(updates).length === 0) {
      return toPageObjectDto(existing);
    }

    const expectedRevision = dto.expectedRevision;
    const filter: Record<string, unknown> = {
      _id: objOid,
      ownerId: ownerOid,
      notebookId: notebookOid,
      pageId: pageOid,
      ...(expectedRevision !== undefined ? { revision: expectedRevision } : {}),
    };

    const updated = await this.objectModel
      .findOneAndUpdate(
        filter,
        {
          $set: {
            ...updates,
            revision: (expectedRevision ?? existing.revision ?? 1) + 1,
          },
        },
        { new: true, runValidators: true },
      )
      .exec();

    if (!updated) {
      const latest = await this.objectModel
        .findOne({ _id: objOid, ownerId: ownerOid, pageId: pageOid })
        .select('revision')
        .lean()
        .exec();
      if (latest && expectedRevision !== undefined) {
        throw new AppException(
          ApiErrorCode.CONFLICT,
          'This page object was updated in another session.',
          HttpStatus.CONFLICT,
          'Conflict',
          {
            conflictType: 'REVISION_CONFLICT',
            objectId: objOid.toString(),
            expectedRevision,
            currentRevision: latest.revision ?? 1,
          },
        );
      }
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Page object not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (nextAssetId && previousAssetId && this.assetsService) {
      await this.assetsService
        .replaceReference(ownerOid, previousAssetId, nextAssetId)
        .catch(() => undefined);
    }

    await this.searchIndexingService?.syncPage(pageOid.toString());
    return toPageObjectDto(updated);
  }

  async duplicate(
    ownerId: string,
    notebookId: string,
    pageId: string,
    objectId: string,
  ): Promise<PageObjectDto> {
    const { ownerOid, notebookOid, pageOid, page } = await this.assertOwnedPage(
      ownerId,
      notebookId,
      pageId,
    );
    const objOid = toObjectId(objectId, 'objectId');

    const source = await this.objectModel
      .findOne({ _id: objOid, ownerId: ownerOid, notebookId: notebookOid, pageId: pageOid })
      .exec();
    if (!source) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Page object not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (source.type === 'image' && source.assetId) {
      await this.resolveOwnedAsset(ownerId, source.assetId.toString());
    }

    const topObj = await this.objectModel
      .findOne({ ownerId: ownerOid, pageId: pageOid })
      .sort({ zIndex: -1 })
      .select('zIndex')
      .lean()
      .exec();

    const created = await this.objectModel.create({
      ownerId: ownerOid,
      notebookId: notebookOid,
      pageId: pageOid,
      type: source.type,
      assetId: source.assetId,
      src: source.src,
      xMm: roundMm(Math.min(source.xMm + 10, Math.max(0, page.width - source.widthMm))),
      yMm: roundMm(Math.min(source.yMm + 10, Math.max(0, page.height - source.heightMm))),
      widthMm: source.widthMm,
      heightMm: source.heightMm,
      rotation: source.rotation,
      zIndex: (topObj?.zIndex ?? source.zIndex) + 1,
      layer: source.layer,
      opacity: source.opacity,
      flipX: source.flipX,
      flipY: source.flipY,
      aspectLocked: source.aspectLocked,
      crop: source.crop ? { ...source.crop } : null,
      style: source.style ? { ...source.style } : undefined,
      ink: source.ink
        ? { ...source.ink, points: source.ink.points.map((pt) => ({ ...pt })) }
        : null,
      shape: source.shape ? { ...source.shape } : null,
      alt: source.alt,
      caption: source.caption,
      groupId: null,
      locked: false,
      revision: 1,
    });

    if (source.type === 'image' && source.assetId) {
      await this.assetsService?.addReference(ownerOid, source.assetId).catch(() => undefined);
    }
    await this.searchIndexingService?.syncPage(pageOid.toString());
    return toPageObjectDto(created);
  }

  async remove(
    ownerId: string,
    notebookId: string,
    pageId: string,
    objectId: string,
  ): Promise<{ message: string; deletedId: string }> {
    const { ownerOid, notebookOid, pageOid } = await this.assertOwnedPage(
      ownerId,
      notebookId,
      pageId,
    );
    const objOid = toObjectId(objectId, 'objectId');

    const deleted = await this.objectModel
      .findOneAndDelete({
        _id: objOid,
        ownerId: ownerOid,
        notebookId: notebookOid,
        pageId: pageOid,
      })
      .exec();
    if (!deleted) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Page object not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (deleted.type === 'image' && deleted.assetId) {
      await this.assetsService?.removeReference(ownerOid, deleted.assetId).catch(() => undefined);
    }
    await this.searchIndexingService?.syncPage(pageOid.toString());
    return {
      message: 'Page object deleted.',
      deletedId: objOid.toString(),
    };
  }

  async updateZOrder(
    ownerId: string,
    notebookId: string,
    pageId: string,
    dto: ZOrderPageObjectDto,
  ): Promise<PageObjectDto[]> {
    const { ownerOid, notebookOid, pageOid } = await this.assertOwnedPage(
      ownerId,
      notebookId,
      pageId,
    );
    const objOid = toObjectId(dto.objectId, 'objectId');

    const all = await this.objectModel
      .find({ ownerId: ownerOid, notebookId: notebookOid, pageId: pageOid })
      .sort({ zIndex: 1, createdAt: 1, _id: 1 })
      .exec();

    const idx = all.findIndex((item) => item._id.equals(objOid));
    if (idx === -1) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Page object not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    const reordered = [...all];
    const [target] = reordered.splice(idx, 1);
    if (target) {
      if (dto.action === 'bring-to-front') {
        reordered.push(target);
      } else if (dto.action === 'send-to-back') {
        reordered.unshift(target);
      } else if (dto.action === 'bring-forward') {
        reordered.splice(Math.min(reordered.length, idx + 1), 0, target);
      } else {
        reordered.splice(Math.max(0, idx - 1), 0, target);
      }
    }

    const ops = reordered.map((item, position) => ({
      updateOne: {
        filter: { _id: item._id, ownerId: ownerOid },
        update: { $set: { zIndex: position + 1 } },
      },
    }));
    if (ops.length > 0) {
      await this.objectModel.bulkWrite(ops);
    }

    const refreshed = await this.objectModel
      .find({ ownerId: ownerOid, notebookId: notebookOid, pageId: pageOid })
      .sort({ zIndex: 1, createdAt: 1, _id: 1 })
      .exec();
    return refreshed.map(toPageObjectDto);
  }

  async snapshotForPage(
    ownerOid: Types.ObjectId,
    pageOid: Types.ObjectId,
    session?: ClientSession,
  ): Promise<PageObjectSnapshotRecord[]> {
    const query = this.objectModel
      .find({ ownerId: ownerOid, pageId: pageOid })
      .sort({ zIndex: 1, createdAt: 1, _id: 1 });
    if (session) query.session(session);
    const docs = await query.exec();
    return docs.map((doc) => ({
      objectId: doc._id.toString(),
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
    }));
  }

  async restoreForPage(
    ownerId: string,
    notebookId: string,
    pageId: string,
    snapshots: readonly PageObjectSnapshotRecord[],
    session?: ClientSession,
  ): Promise<void> {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const notebookOid = toObjectId(notebookId, 'notebookId');
    const pageOid = toObjectId(pageId, 'pageId');

    const assetIds = Array.from(
      new Set(
        snapshots
          .filter((s) => (s.type ?? 'image') === 'image' && s.assetId)
          .map((s) => s.assetId as string),
      ),
    );
    if (assetIds.length > 0 && this.assetsService) {
      await this.assetsService.assertAssetsOwned(ownerId, assetIds);
    }

    const delOp = this.objectModel.deleteMany({ ownerId: ownerOid, pageId: pageOid });
    if (session) delOp.session(session);
    await delOp.exec();

    if (snapshots.length > 0) {
      const docs = snapshots.map((s) => ({
        ...(s.objectId && Types.ObjectId.isValid(s.objectId)
          ? { _id: new Types.ObjectId(s.objectId) }
          : {}),
        ownerId: ownerOid,
        notebookId: notebookOid,
        pageId: pageOid,
        type: s.type ?? 'image',
        assetId: s.assetId ? toObjectId(s.assetId, 'assetId') : null,
        src: s.src ?? '',
        xMm: s.xMm,
        yMm: s.yMm,
        widthMm: s.widthMm,
        heightMm: s.heightMm,
        rotation: s.rotation,
        zIndex: s.zIndex,
        layer: s.layer,
        opacity: s.opacity,
        flipX: s.flipX,
        flipY: s.flipY,
        aspectLocked: s.aspectLocked,
        crop: s.crop,
        style: s.style,
        ink: s.ink ?? null,
        shape: s.shape ?? null,
        alt: s.alt,
        caption: s.caption,
        groupId: s.groupId,
        locked: s.locked,
        revision: 1,
      }));
      await this.objectModel.insertMany(docs, session ? { session } : {});
    }
  }

  async deleteByPageInSession(
    ownerOid: Types.ObjectId,
    pageOid: Types.ObjectId,
    session?: ClientSession,
  ): Promise<void> {
    const op = this.objectModel.deleteMany({ ownerId: ownerOid, pageId: pageOid });
    if (session) op.session(session);
    await op.exec();
  }

  async deleteByNotebookInSession(
    ownerOid: Types.ObjectId,
    notebookOid: Types.ObjectId,
    session?: ClientSession,
  ): Promise<void> {
    const op = this.objectModel.deleteMany({ ownerId: ownerOid, notebookId: notebookOid });
    if (session) op.session(session);
    await op.exec();
  }

  async deleteByNotebooksInSession(
    ownerOid: Types.ObjectId,
    notebookOids: Types.ObjectId[],
    session?: ClientSession,
  ): Promise<void> {
    if (notebookOids.length === 0) return;
    const op = this.objectModel.deleteMany({
      ownerId: ownerOid,
      notebookId: { $in: notebookOids },
    });
    if (session) op.session(session);
    await op.exec();
  }

  private async resolveOwnedAsset(
    ownerId: string,
    assetId: string,
  ): Promise<{ id: string; secureUrl: string }> {
    if (!this.assetsService) {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'AssetsService unavailable.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const asset = await this.assetsService.getAsset(ownerId, assetId);
    if (asset.status === 'deleted' || asset.status === 'deleting') {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Deleted assets cannot be inserted.',
        HttpStatus.BAD_REQUEST,
      );
    }
    return { id: asset.id, secureUrl: asset.secureUrl };
  }

  private async assertOwnedPage(ownerId: string, notebookId: string, pageId: string) {
    const ownerOid = toObjectId(ownerId, 'ownerId');
    const notebookOid = toObjectId(notebookId, 'notebookId');
    const pageOid = toObjectId(pageId, 'pageId');

    const page = await this.pageModel
      .findOne({ _id: pageOid, ownerId: ownerOid, notebookId: notebookOid })
      .select('width height canvasRevision')
      .lean()
      .exec();
    if (!page) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Page not found.', HttpStatus.NOT_FOUND);
    }
    return { ownerOid, notebookOid, pageOid, page };
  }
}
