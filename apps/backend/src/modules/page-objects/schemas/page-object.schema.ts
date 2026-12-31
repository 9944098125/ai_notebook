import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type HydratedDocument, Types } from 'mongoose';

import { PAGE_MAX_DIMENSION_MM } from '../../pages/pages.constants';
import {
  PAGE_OBJECT_INK_TOOLS,
  PAGE_OBJECT_LAYERS,
  PAGE_OBJECT_MAX_ALT_LENGTH,
  PAGE_OBJECT_MAX_CAPTION_LENGTH,
  PAGE_OBJECT_MAX_STROKE_WIDTH_MM,
  PAGE_OBJECT_MIN_SIZE_MM,
  PAGE_OBJECT_MIN_STROKE_WIDTH_MM,
  PAGE_OBJECT_SHADOWS,
  PAGE_OBJECT_SHAPE_KINDS,
  PAGE_OBJECT_TYPES,
  type PageObjectInkTool,
  type PageObjectLayer,
  type PageObjectShadow,
  type PageObjectShapeKind,
  type PageObjectType,
} from '../page-objects.constants';

@Schema({ _id: false })
export class PageObjectCrop {
  @Prop({ type: Number, required: true, min: 0, max: 100 })
  x!: number;

  @Prop({ type: Number, required: true, min: 0, max: 100 })
  y!: number;

  @Prop({ type: Number, required: true, min: 0.1, max: 100 })
  width!: number;

  @Prop({ type: Number, required: true, min: 0.1, max: 100 })
  height!: number;
}

export const PageObjectCropSchema = SchemaFactory.createForClass(PageObjectCrop);

@Schema({ _id: false })
export class PageObjectStyle {
  @Prop({ type: Number, default: 8, min: 0, max: 48 })
  borderRadius!: number;

  @Prop({ type: Number, default: 0, min: 0, max: 12 })
  borderWidth!: number;

  @Prop({ type: String, default: 'transparent', trim: true, maxlength: 40 })
  borderColor!: string;

  @Prop({ type: String, enum: PAGE_OBJECT_SHADOWS, default: 'none' })
  shadow!: PageObjectShadow;
}

export const PageObjectStyleSchema = SchemaFactory.createForClass(PageObjectStyle);

@Schema({ _id: false })
export class PageObjectInkPoint {
  @Prop({ type: Number, required: true, min: 0, max: PAGE_MAX_DIMENSION_MM })
  xMm!: number;

  @Prop({ type: Number, required: true, min: 0, max: PAGE_MAX_DIMENSION_MM })
  yMm!: number;

  @Prop({ type: Number, required: false, min: 0, max: 1 })
  p?: number;

  @Prop({ type: Number, required: false, min: -90, max: 90 })
  tx?: number;

  @Prop({ type: Number, required: false, min: -90, max: 90 })
  ty?: number;
}

export const PageObjectInkPointSchema = SchemaFactory.createForClass(PageObjectInkPoint);

@Schema({ _id: false })
export class PageObjectInk {
  @Prop({ type: String, enum: PAGE_OBJECT_INK_TOOLS, required: true, default: 'pen' })
  tool!: PageObjectInkTool;

  @Prop({ type: String, required: true, trim: true, maxlength: 40 })
  color!: string;

  @Prop({
    type: Number,
    required: true,
    min: PAGE_OBJECT_MIN_STROKE_WIDTH_MM,
    max: PAGE_OBJECT_MAX_STROKE_WIDTH_MM,
  })
  strokeWidthMm!: number;

  @Prop({ type: [PageObjectInkPointSchema], required: true, default: [] })
  points!: PageObjectInkPoint[];
}

export const PageObjectInkSchema = SchemaFactory.createForClass(PageObjectInk);

@Schema({ _id: false })
export class PageObjectShape {
  @Prop({ type: String, enum: PAGE_OBJECT_SHAPE_KINDS, required: true, default: 'rect' })
  kind!: PageObjectShapeKind;

  @Prop({ type: String, required: true, trim: true, maxlength: 40 })
  strokeColor!: string;

  @Prop({
    type: Number,
    required: true,
    min: PAGE_OBJECT_MIN_STROKE_WIDTH_MM,
    max: PAGE_OBJECT_MAX_STROKE_WIDTH_MM,
  })
  strokeWidthMm!: number;

  @Prop({ type: String, default: 'transparent', trim: true, maxlength: 40 })
  fillColor!: string;

  @Prop({ type: Number, default: 0, min: 0, max: 50 })
  cornerRadiusMm?: number;
}

export const PageObjectShapeSchema = SchemaFactory.createForClass(PageObjectShape);

@Schema({
  timestamps: true,
  collection: 'page_objects',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.__v;
      return ret;
    },
  },
  toObject: {
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.__v;
      return ret;
    },
  },
})
export class PageObject {
  @Prop({ type: Types.ObjectId, required: true, index: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true, index: true })
  notebookId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true, index: true })
  pageId!: Types.ObjectId;

  @Prop({ type: String, enum: PAGE_OBJECT_TYPES, required: true, default: 'image' })
  type!: PageObjectType;

  @Prop({ type: Types.ObjectId, required: false, default: null })
  assetId!: Types.ObjectId | null;

  @Prop({ type: String, required: false, default: '', trim: true })
  src!: string;

  @Prop({ type: Number, required: true, min: 0, max: PAGE_MAX_DIMENSION_MM })
  xMm!: number;

  @Prop({ type: Number, required: true, min: 0, max: PAGE_MAX_DIMENSION_MM })
  yMm!: number;

  @Prop({ type: Number, required: true, min: PAGE_OBJECT_MIN_SIZE_MM, max: PAGE_MAX_DIMENSION_MM })
  widthMm!: number;

  @Prop({ type: Number, required: true, min: PAGE_OBJECT_MIN_SIZE_MM, max: PAGE_MAX_DIMENSION_MM })
  heightMm!: number;

  @Prop({ type: Number, default: 0, min: -360, max: 360 })
  rotation!: number;

  @Prop({ type: Number, default: 1, min: -1000, max: 10000 })
  zIndex!: number;

  @Prop({ type: String, enum: PAGE_OBJECT_LAYERS, default: 'above' })
  layer!: PageObjectLayer;

  @Prop({ type: Number, default: 1, min: 0.05, max: 1 })
  opacity!: number;

  @Prop({ type: Boolean, default: false })
  flipX!: boolean;

  @Prop({ type: Boolean, default: false })
  flipY!: boolean;

  @Prop({ type: Boolean, default: true })
  aspectLocked!: boolean;

  @Prop({ type: PageObjectCropSchema, default: null })
  crop!: PageObjectCrop | null;

  @Prop({
    type: PageObjectStyleSchema,
    default: () => ({
      borderRadius: 8,
      borderWidth: 0,
      borderColor: 'transparent',
      shadow: 'none',
    }),
  })
  style!: PageObjectStyle;

  @Prop({ type: PageObjectInkSchema, default: null })
  ink!: PageObjectInk | null;

  @Prop({ type: PageObjectShapeSchema, default: null })
  shape!: PageObjectShape | null;

  @Prop({ type: String, default: '', trim: true, maxlength: PAGE_OBJECT_MAX_ALT_LENGTH })
  alt!: string;

  @Prop({ type: String, default: '', trim: true, maxlength: PAGE_OBJECT_MAX_CAPTION_LENGTH })
  caption!: string;

  @Prop({ type: String, default: null, trim: true, maxlength: 64 })
  groupId!: string | null;

  @Prop({ type: Boolean, default: false })
  locked!: boolean;

  @Prop({ type: Number, required: true, default: 1, min: 1 })
  revision!: number;

  createdAt!: Date;
  updatedAt!: Date;
}

export type PageObjectDocument = HydratedDocument<PageObject>;
export const PageObjectSchema = SchemaFactory.createForClass(PageObject);

PageObjectSchema.index({ ownerId: 1, notebookId: 1, pageId: 1, zIndex: 1, createdAt: 1 });
PageObjectSchema.index({ ownerId: 1, assetId: 1 });
