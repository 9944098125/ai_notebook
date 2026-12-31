import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type HydratedDocument, Types } from 'mongoose';

import {
  ASSET_PROVIDERS,
  ASSET_RESOURCE_TYPES,
  ASSET_STATUSES,
  type AssetProvider,
  type AssetResourceType,
  type AssetStatus,
} from '../assets.constants';

@Schema({
  timestamps: true,
  collection: 'assets',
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
export class Asset {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: String, enum: ASSET_PROVIDERS, required: true, default: 'cloudinary' })
  provider!: AssetProvider;

  @Prop({ type: String, required: true, trim: true, maxlength: 256 })
  publicId!: string;

  @Prop({ type: String, required: true, maxlength: 512 })
  secureUrl!: string;

  @Prop({ type: String, enum: ASSET_RESOURCE_TYPES, required: true, default: 'image' })
  resourceType!: AssetResourceType;

  @Prop({ type: String, default: null, maxlength: 24 })
  format!: string | null;

  @Prop({ type: String, required: true, maxlength: 64 })
  mimeType!: string;

  @Prop({ type: Number, required: true, min: 1 })
  fileSize!: number;

  @Prop({ type: Number, default: null, min: 1 })
  width!: number | null;

  @Prop({ type: Number, default: null, min: 1 })
  height!: number | null;

  @Prop({ type: String, required: true, lowercase: true, match: /^[0-9a-f]{64}$/ })
  sha256!: string;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  refCount!: number;

  @Prop({ type: String, enum: ASSET_STATUSES, required: true, default: 'active' })
  status!: AssetStatus;

  @Prop({ type: Date, default: null })
  lastReferencedAt!: Date | null;

  @Prop({ type: Date, default: null })
  orphanedAt!: Date | null;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  deletionAttempts!: number;

  @Prop({ type: String, default: null, maxlength: 240 })
  lastError!: string | null;

  createdAt!: Date;
  updatedAt!: Date;
}

export type AssetDocument = HydratedDocument<Asset>;
export const AssetSchema = SchemaFactory.createForClass(Asset);

// Owner-scoped asset lookup.
AssetSchema.index({ ownerId: 1, _id: 1 });
// DB-enforced owner-scoped SHA-256 deduplication for live/reusable assets.
AssetSchema.index(
  { ownerId: 1, sha256: 1, resourceType: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['active', 'orphaned'] } },
  },
);
// Owner-scoped Cloudinary public ID lookup.
AssetSchema.index({ ownerId: 1, publicId: 1 });
// Fast orphan cleanup queries.
AssetSchema.index({ status: 1, refCount: 1, orphanedAt: 1 });
// Fast owner-scoped paginated listing & status/type filtering.
AssetSchema.index({ ownerId: 1, status: 1, resourceType: 1, createdAt: -1 });
