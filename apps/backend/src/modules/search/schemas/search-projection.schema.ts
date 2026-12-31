import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type HydratedDocument, Types } from 'mongoose';

import { PAGE_TEMPLATE_IDS, type PageTemplateId } from '../../pages/page-templates';
import { SEARCH_ENTITY_TYPES, type SearchEntityType } from '../search.constants';

@Schema({
  timestamps: true,
  collection: 'search_projections',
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
export class SearchProjection {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: String, enum: SEARCH_ENTITY_TYPES, required: true })
  entityType!: SearchEntityType;

  @Prop({ type: Types.ObjectId, required: true })
  entityId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Topic', default: null })
  topicId!: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Notebook', default: null })
  notebookId!: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'NotebookPage', default: null })
  pageId!: Types.ObjectId | null;

  @Prop({ type: Number, default: null })
  pageNumber!: number | null;

  @Prop({ type: String, trim: true, default: '' })
  topicTitle!: string;

  @Prop({ type: String, trim: true, default: '' })
  notebookTitle!: string;

  @Prop({ type: String, trim: true, default: '' })
  pageTitle!: string;

  @Prop({ type: String, trim: true, lowercase: true, default: '' })
  searchTitle!: string;

  @Prop({ type: String, default: '' })
  plainText!: string;

  @Prop({ type: String, default: '' })
  tableText!: string;

  @Prop({ type: String, default: '' })
  listText!: string;

  @Prop({ type: String, default: '' })
  recognizedText!: string;

  @Prop({ type: String, default: '' })
  assetKeywords!: string;

  @Prop({ type: [String], default: [] })
  tags!: string[];

  @Prop({ type: String, enum: PAGE_TEMPLATE_IDS, default: null })
  pageTemplate!: PageTemplateId | null;

  @Prop({ type: Boolean, default: false })
  isArchived!: boolean;

  @Prop({ type: Date, required: true })
  entityCreatedAt!: Date;

  @Prop({ type: Date, required: true })
  entityUpdatedAt!: Date;

  createdAt!: Date;
  updatedAt!: Date;
}

export type SearchProjectionDocument = HydratedDocument<SearchProjection>;
export const SearchProjectionSchema = SchemaFactory.createForClass(SearchProjection);

// Unique owner-scoped entity projection identity for idempotent upserts & deletes.
SearchProjectionSchema.index({ ownerId: 1, entityType: 1, entityId: 1 }, { unique: true });

// Owner-scoped filtered listing & deterministic sorting.
SearchProjectionSchema.index({ ownerId: 1, isArchived: 1, entityUpdatedAt: -1, _id: -1 });
SearchProjectionSchema.index({
  ownerId: 1,
  isArchived: 1,
  topicId: 1,
  notebookId: 1,
  pageTemplate: 1,
});
SearchProjectionSchema.index({ ownerId: 1, tags: 1 });
SearchProjectionSchema.index({ ownerId: 1, isArchived: 1, searchTitle: 1, entityUpdatedAt: -1 });
SearchProjectionSchema.index({ ownerId: 1, notebookId: 1 });
SearchProjectionSchema.index({ ownerId: 1, topicId: 1 });

// Weighted MongoDB full-text index across all searchable fields.
SearchProjectionSchema.index(
  {
    pageTitle: 'text',
    notebookTitle: 'text',
    topicTitle: 'text',
    tags: 'text',
    recognizedText: 'text',
    assetKeywords: 'text',
    tableText: 'text',
    listText: 'text',
    plainText: 'text',
  },
  {
    weights: {
      pageTitle: 10,
      notebookTitle: 9,
      topicTitle: 9,
      tags: 6,
      recognizedText: 5,
      assetKeywords: 4,
      tableText: 4,
      listText: 4,
      plainText: 3,
    },
    name: 'search_projection_text_idx',
  },
);
