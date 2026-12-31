import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

import {
  REUSABLE_BLOCK_DESCRIPTION_MAX_LENGTH,
  REUSABLE_BLOCK_NAME_MAX_LENGTH,
} from '../reusable-blocks.constants';

@Schema({
  timestamps: true,
  collection: 'reusable_blocks',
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
export class ReusableBlock {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: REUSABLE_BLOCK_NAME_MAX_LENGTH })
  name!: string;

  @Prop({
    type: String,
    trim: true,
    default: '',
    maxlength: REUSABLE_BLOCK_DESCRIPTION_MAX_LENGTH,
  })
  description!: string;

  @Prop({ type: [MongooseSchema.Types.Mixed], required: true })
  content!: Record<string, unknown>[];

  createdAt!: Date;
  updatedAt!: Date;
}

export type ReusableBlockDocument = HydratedDocument<ReusableBlock>;
export const ReusableBlockSchema = SchemaFactory.createForClass(ReusableBlock);

ReusableBlockSchema.index({ ownerId: 1, updatedAt: -1, _id: -1 });
ReusableBlockSchema.index({ ownerId: 1, name: 1 });
