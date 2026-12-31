import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type HydratedDocument, Types } from 'mongoose';

export const NOTIFICATION_CATEGORIES = [
  'account_security',
  'workspace',
  'study',
  'system',
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

@Schema({
  timestamps: true,
  collection: 'notifications',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.__v;
      return ret;
    },
  },
})
export class Notification {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: String, enum: NOTIFICATION_CATEGORIES, required: true, default: 'workspace' })
  category!: NotificationCategory;

  @Prop({ type: String, required: true, trim: true, maxlength: 80 })
  type!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 140 })
  title!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 400 })
  message!: string;

  @Prop({ type: String, default: null, trim: true, maxlength: 240 })
  href!: string | null;

  @Prop({ type: String, default: null, trim: true, maxlength: 160 })
  dedupeKey!: string | null;

  @Prop({ type: Boolean, default: false })
  isRead!: boolean;

  @Prop({ type: Date, default: null })
  readAt!: Date | null;

  createdAt!: Date;
  updatedAt!: Date;
}

export type NotificationDocument = HydratedDocument<Notification>;
export const NotificationSchema = SchemaFactory.createForClass(Notification);

NotificationSchema.index({ ownerId: 1, createdAt: -1, _id: -1 });
NotificationSchema.index({ ownerId: 1, isRead: 1, createdAt: -1 });
NotificationSchema.index(
  { ownerId: 1, dedupeKey: 1 },
  {
    unique: true,
    partialFilterExpression: { dedupeKey: { $type: 'string' } },
  },
);
