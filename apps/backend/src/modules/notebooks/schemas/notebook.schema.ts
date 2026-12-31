import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

import {
  COVER_COLORS,
  COVER_GRADIENTS,
  COVER_ICONS,
  COVER_PATTERNS,
  COVER_TYPES,
  NOTEBOOK_DESCRIPTION_MAX_LENGTH,
  NOTEBOOK_SUBTITLE_MAX_LENGTH,
  NOTEBOOK_TITLE_MAX_LENGTH,
  type CoverColor,
  type CoverGradient,
  type CoverIcon,
  type CoverPattern,
  type CoverType,
} from '../notebooks.constants';

@Schema({ _id: false })
export class NotebookHeaderFooterConfig {
  @Prop({ type: Boolean, default: false })
  enabled!: boolean;

  @Prop({ type: String, trim: true, default: '', maxlength: 160 })
  text!: string;

  @Prop({ type: String, enum: ['left', 'center', 'right'], default: 'left' })
  align!: 'left' | 'center' | 'right';
}

export const NotebookHeaderFooterConfigSchema = SchemaFactory.createForClass(
  NotebookHeaderFooterConfig,
);

@Schema({
  timestamps: true,
  collection: 'notebooks',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.coverImagePublicId;
      delete ret.coverAssetId;
      delete ret.__v;
      return ret;
    },
  },
  toObject: {
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.coverImagePublicId;
      delete ret.coverAssetId;
      delete ret.__v;
      return ret;
    },
  },
})
export class Notebook {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Topic', default: null, index: true })
  topicId!: Types.ObjectId | null;

  @Prop({ required: true, trim: true, maxlength: NOTEBOOK_TITLE_MAX_LENGTH })
  title!: string;

  @Prop({ type: String, trim: true, default: '', maxlength: NOTEBOOK_DESCRIPTION_MAX_LENGTH })
  description!: string;

  @Prop({ type: String, trim: true, default: '', maxlength: NOTEBOOK_SUBTITLE_MAX_LENGTH })
  subtitle!: string;

  @Prop({ type: String, enum: COVER_TYPES, default: 'gradient' })
  coverType!: CoverType;

  @Prop({ type: String, enum: COVER_COLORS, default: 'sage' })
  coverColor!: CoverColor;

  @Prop({ type: String, enum: COVER_GRADIENTS, default: 'forest' })
  coverGradient!: CoverGradient;

  @Prop({ type: String, enum: COVER_PATTERNS, default: 'dots' })
  coverPattern!: CoverPattern;

  @Prop({ type: String, enum: COVER_ICONS, default: 'book' })
  coverIcon!: CoverIcon;

  @Prop({ type: String, default: null, maxlength: 512 })
  coverImageUrl!: string | null;

  @Prop({ type: String, default: null, maxlength: 256, select: false })
  coverImagePublicId!: string | null;

  @Prop({ type: Types.ObjectId, ref: 'Asset', default: null, select: false })
  coverAssetId?: Types.ObjectId | null;

  @Prop({ type: Boolean, default: false })
  isFavorite!: boolean;

  @Prop({ type: Number, default: 0 })
  sortOrder!: number;

  @Prop({ type: Date, default: null })
  lastOpenedAt!: Date | null;

  @Prop({
    type: NotebookHeaderFooterConfigSchema,
    default: () => ({ enabled: false, text: '', align: 'left' }),
  })
  defaultHeader?: NotebookHeaderFooterConfig;

  @Prop({
    type: NotebookHeaderFooterConfigSchema,
    default: () => ({ enabled: false, text: '', align: 'center' }),
  })
  defaultFooter?: NotebookHeaderFooterConfig;

  createdAt!: Date;
  updatedAt!: Date;
}

export type NotebookDocument = HydratedDocument<Notebook>;
export const NotebookSchema = SchemaFactory.createForClass(Notebook);

// Owner-scoped compound indexes for filtering, favorites, sorting, and topic lookup.
NotebookSchema.index({ ownerId: 1, topicId: 1, sortOrder: 1, _id: 1 });
NotebookSchema.index({ ownerId: 1, updatedAt: -1, _id: -1 });
NotebookSchema.index({ ownerId: 1, createdAt: -1, _id: -1 });
NotebookSchema.index({ ownerId: 1, lastOpenedAt: -1, _id: -1 });
NotebookSchema.index({ ownerId: 1, isFavorite: 1, updatedAt: -1, _id: -1 });
NotebookSchema.index({ ownerId: 1, title: 1, _id: 1 });
