import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

import {
  DEFAULT_PAGE_BACKGROUND_COLOR,
  PAGE_BACKGROUND_TYPES,
  PAGE_CANONICAL_UNIT,
  PAGE_DOCUMENT_VERSION,
  PAGE_MAX_DIMENSION_MM,
  PAGE_MIN_DIMENSION_MM,
  PAGE_ORIENTATIONS,
  PAGE_SIZE_PRESETS_MM,
  PAGE_TITLE_MAX_LENGTH,
  type PageBackgroundType,
  type PageOrientation,
} from '../pages.constants';
import { type PageStructuredDocument } from '../page-templates';
import type { PageObjectSnapshotRecord } from '../../page-objects/page-objects.service';
import {
  PAGE_VERSION_LABEL_MAX_LENGTH,
  PAGE_VERSION_REASONS,
  PAGE_VERSION_SNAPSHOT_TYPES,
  type PageVersionReason,
  type PageVersionSnapshotType,
} from '../page-versions.constants';

@Schema({ _id: false })
export class PageVersionSettings {
  @Prop({ required: true, trim: true, maxlength: PAGE_TITLE_MAX_LENGTH })
  title!: string;

  @Prop({
    type: Number,
    required: true,
    min: PAGE_MIN_DIMENSION_MM,
    max: PAGE_MAX_DIMENSION_MM,
    default: PAGE_SIZE_PRESETS_MM.a4.width,
  })
  width!: number;

  @Prop({
    type: Number,
    required: true,
    min: PAGE_MIN_DIMENSION_MM,
    max: PAGE_MAX_DIMENSION_MM,
    default: PAGE_SIZE_PRESETS_MM.a4.height,
  })
  height!: number;

  @Prop({ type: String, enum: [PAGE_CANONICAL_UNIT], required: true, default: PAGE_CANONICAL_UNIT })
  unit!: typeof PAGE_CANONICAL_UNIT;

  @Prop({ type: String, enum: PAGE_ORIENTATIONS, required: true, default: 'portrait' })
  orientation!: PageOrientation;

  @Prop({ type: String, enum: PAGE_BACKGROUND_TYPES, required: true, default: 'plain' })
  backgroundType!: PageBackgroundType;

  @Prop({ type: String, required: true, default: DEFAULT_PAGE_BACKGROUND_COLOR })
  backgroundColor!: string;

  @Prop({ type: Boolean, required: true, default: true })
  showPageNumber!: boolean;

  @Prop({
    type: Object,
    default: () => ({ mode: 'inherit', text: '', align: 'left' }),
  })
  headerOverride?: {
    mode: 'inherit' | 'custom' | 'none';
    text: string;
    align: 'left' | 'center' | 'right';
  };

  @Prop({
    type: Object,
    default: () => ({ mode: 'inherit', text: '', align: 'center' }),
  })
  footerOverride?: {
    mode: 'inherit' | 'custom' | 'none';
    text: string;
    align: 'left' | 'center' | 'right';
  };
}

export const PageVersionSettingsSchema = SchemaFactory.createForClass(PageVersionSettings);

@Schema({
  timestamps: true,
  collection: 'page_versions',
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
export class PageVersion {
  @Prop({ type: Types.ObjectId, required: true, index: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true, index: true })
  notebookId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true, index: true })
  pageId!: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 1 })
  sourceRevision!: number;

  @Prop({ type: String, enum: PAGE_VERSION_SNAPSHOT_TYPES, required: true })
  snapshotType!: PageVersionSnapshotType;

  @Prop({ type: String, enum: PAGE_VERSION_REASONS, required: true, default: 'auto_edit' })
  reason!: PageVersionReason;

  @Prop({
    type: String,
    trim: true,
    maxlength: PAGE_VERSION_LABEL_MAX_LENGTH,
    default: null,
  })
  label!: string | null;

  @Prop({ type: String, required: true, maxlength: 64 })
  contentHash!: string;

  @Prop({ type: Number, required: true, default: PAGE_DOCUMENT_VERSION, min: 1 })
  documentVersion!: number;

  @Prop({
    type: MongooseSchema.Types.Mixed,
    required: true,
  })
  document!: PageStructuredDocument;

  @Prop({ type: PageVersionSettingsSchema, required: true })
  settings!: PageVersionSettings;

  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] })
  objectsSnapshot!: PageObjectSnapshotRecord[];

  createdAt!: Date;
  updatedAt!: Date;
}

export type PageVersionDocument = HydratedDocument<PageVersion>;
export const PageVersionSchema = SchemaFactory.createForClass(PageVersion);

// Owner & page-scoped chronological listing (newest first).
PageVersionSchema.index({ ownerId: 1, pageId: 1, createdAt: -1, _id: -1 });
// Fast retention pruning of automatic snapshots without scanning named checkpoints.
PageVersionSchema.index({ ownerId: 1, pageId: 1, snapshotType: 1, createdAt: -1 });
// Fast notebook/topic cascade deletion.
PageVersionSchema.index({ ownerId: 1, notebookId: 1 });
// Fast duplicate lookup per revision & snapshot type.
PageVersionSchema.index({ ownerId: 1, pageId: 1, sourceRevision: 1, snapshotType: 1 });
