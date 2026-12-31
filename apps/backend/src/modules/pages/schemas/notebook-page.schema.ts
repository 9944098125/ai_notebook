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
import {
  PAGE_TEMPLATE_IDS,
  type PageStructuredDocument,
  type PageTemplateId,
} from '../page-templates';

@Schema({ _id: false })
export class PageHeaderFooterOverride {
  @Prop({ type: String, enum: ['inherit', 'custom', 'none'], default: 'inherit' })
  mode!: 'inherit' | 'custom' | 'none';

  @Prop({ type: String, trim: true, default: '', maxlength: 160 })
  text!: string;

  @Prop({ type: String, enum: ['left', 'center', 'right'], default: 'left' })
  align!: 'left' | 'center' | 'right';
}

export const PageHeaderFooterOverrideSchema =
  SchemaFactory.createForClass(PageHeaderFooterOverride);

@Schema({
  timestamps: true,
  collection: 'notebook_pages',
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
export class NotebookPage {
  @Prop({ type: Types.ObjectId, required: true, index: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true, index: true })
  notebookId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: PAGE_TITLE_MAX_LENGTH })
  title!: string;

  @Prop({ type: Number, required: true, min: 1 })
  pageNumber!: number;

  @Prop({ type: String, enum: PAGE_TEMPLATE_IDS, required: true, default: 'blank' })
  templateId!: PageTemplateId;

  @Prop({ type: Number, required: true, default: PAGE_DOCUMENT_VERSION, min: 1 })
  documentVersion!: number;

  @Prop({ type: Number, required: true, default: 1, min: 1 })
  revision!: number;

  @Prop({ type: Number, required: true, default: 1, min: 1 })
  canvasRevision!: number;

  @Prop({
    type: MongooseSchema.Types.Mixed,
    required: true,
    default: () => ({ type: 'doc', version: PAGE_DOCUMENT_VERSION, content: [] }),
  })
  document!: PageStructuredDocument;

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
    type: PageHeaderFooterOverrideSchema,
    default: () => ({ mode: 'inherit', text: '', align: 'left' }),
  })
  headerOverride?: PageHeaderFooterOverride;

  @Prop({
    type: PageHeaderFooterOverrideSchema,
    default: () => ({ mode: 'inherit', text: '', align: 'center' }),
  })
  footerOverride?: PageHeaderFooterOverride;

  createdAt!: Date;
  updatedAt!: Date;
}

export type NotebookPageDocument = HydratedDocument<NotebookPage>;
export const NotebookPageSchema = SchemaFactory.createForClass(NotebookPage);

// Strict DB-level guarantee: no duplicate page numbers within any notebook.
NotebookPageSchema.index({ notebookId: 1, pageNumber: 1 }, { unique: true });
NotebookPageSchema.index({ ownerId: 1, notebookId: 1, pageNumber: 1 });
