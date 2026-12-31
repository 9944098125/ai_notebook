import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type HydratedDocument, Types } from 'mongoose';

import { SEARCH_MAX_QUERY_LENGTH } from '../search.constants';

@Schema({
  timestamps: true,
  collection: 'recent_searches',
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
export class RecentSearch {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true, maxlength: SEARCH_MAX_QUERY_LENGTH })
  query!: string;

  @Prop({
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: SEARCH_MAX_QUERY_LENGTH,
  })
  normalizedQuery!: string;

  @Prop({ type: Date, required: true, default: () => new Date() })
  lastSearchedAt!: Date;

  createdAt!: Date;
  updatedAt!: Date;
}

export type RecentSearchDocument = HydratedDocument<RecentSearch>;
export const RecentSearchSchema = SchemaFactory.createForClass(RecentSearch);

RecentSearchSchema.index({ ownerId: 1, normalizedQuery: 1 }, { unique: true });
RecentSearchSchema.index({ ownerId: 1, lastSearchedAt: -1 });
