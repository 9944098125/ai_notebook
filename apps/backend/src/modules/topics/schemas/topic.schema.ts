import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

import {
  TOPIC_COLOR_KEYS,
  TOPIC_DESCRIPTION_MAX_LENGTH,
  TOPIC_ICON_KEYS,
  TOPIC_MAX_TAGS,
  TOPIC_STATUSES,
  TOPIC_TITLE_MAX_LENGTH,
  type TopicColorKey,
  type TopicIconKey,
  type TopicStatus,
} from '../topics.constants';

@Schema({
  timestamps: true,
  collection: 'topics',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.__v;
      return ret;
    },
  },
})
export class Topic {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: TOPIC_TITLE_MAX_LENGTH })
  title!: string;

  @Prop({ type: String, trim: true, default: '', maxlength: TOPIC_DESCRIPTION_MAX_LENGTH })
  description!: string;

  @Prop({ type: String, enum: TOPIC_STATUSES, default: 'not_started' })
  status!: TopicStatus;

  @Prop({ type: Date, required: true, default: () => new Date() })
  startDate!: Date;

  @Prop({ type: Date, default: null })
  targetDate!: Date | null;

  @Prop({ type: Date, default: null })
  completedAt!: Date | null;

  @Prop({
    type: [String],
    default: [],
    validate: {
      validator: (tags: string[]) => tags.length <= TOPIC_MAX_TAGS,
      message: `A topic can have at most ${TOPIC_MAX_TAGS} tags.`,
    },
  })
  tags!: string[];

  @Prop({ type: String, enum: TOPIC_ICON_KEYS, default: 'folder' })
  icon!: TopicIconKey;

  @Prop({ type: String, enum: TOPIC_COLOR_KEYS, default: 'sage' })
  color!: TopicColorKey;

  @Prop({ type: Boolean, default: false })
  isArchived!: boolean;

  @Prop({ type: Number, default: 0 })
  sortOrder!: number;

  createdAt!: Date;
  updatedAt!: Date;
}

export type TopicDocument = HydratedDocument<Topic>;
export const TopicSchema = SchemaFactory.createForClass(Topic);

// Owner-scoped compound indexes for deterministic listing, filtering, and sorting.
TopicSchema.index({ ownerId: 1, isArchived: 1, sortOrder: 1, _id: 1 });
TopicSchema.index({ ownerId: 1, isArchived: 1, updatedAt: -1, _id: -1 });
TopicSchema.index({ ownerId: 1, isArchived: 1, createdAt: -1, _id: -1 });
TopicSchema.index({ ownerId: 1, isArchived: 1, status: 1 });
TopicSchema.index({ ownerId: 1, title: 1, _id: 1 });
TopicSchema.index({ ownerId: 1, tags: 1 });
