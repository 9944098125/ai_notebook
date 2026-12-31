import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

import {
  AI_PLAN_STATUSES,
  AI_SCOPES,
  GLOBAL_AI_ACTION_TYPES,
  type AiPlanStatus,
  type AiScope,
  type GlobalAiActionType,
} from '../ai.constants';

@Schema({ _id: false })
export class AiPlanOperationRecord {
  @Prop({ type: String, required: true })
  actionId!: string;

  @Prop({ type: String, enum: GLOBAL_AI_ACTION_TYPES, required: true })
  type!: GlobalAiActionType;

  @Prop({ type: String, required: true, trim: true, maxlength: 160 })
  target!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 280 })
  summary!: string;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  payload!: Record<string, unknown>;

  @Prop({
    type: String,
    enum: ['pending', 'completed', 'failed', 'skipped'],
    default: 'pending',
  })
  status!: 'pending' | 'completed' | 'failed' | 'skipped';

  @Prop({ type: String, default: null })
  resultId!: string | null;

  @Prop({ type: String, default: null })
  error!: string | null;
}

export const AiPlanOperationRecordSchema = SchemaFactory.createForClass(AiPlanOperationRecord);

@Schema({
  timestamps: true,
  collection: 'ai_action_plans',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.__v;
      return ret;
    },
  },
})
export class AiActionPlan {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: String, enum: AI_SCOPES, default: 'global' })
  scope!: AiScope;

  @Prop({ type: Types.ObjectId, ref: 'AiConversation', required: true, index: true })
  conversationId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'AiMessage', default: null })
  messageId!: Types.ObjectId | null;

  @Prop({ type: String, enum: AI_PLAN_STATUSES, default: 'pending' })
  status!: AiPlanStatus;

  @Prop({ type: String, required: true, trim: true, maxlength: 160 })
  title!: string;

  @Prop({ type: [AiPlanOperationRecordSchema], default: [] })
  operations!: AiPlanOperationRecord[];

  @Prop({ type: Date, required: true })
  expiresAt!: Date;

  @Prop({ type: Date, default: null })
  executedAt!: Date | null;

  createdAt!: Date;
  updatedAt!: Date;
}

export type AiActionPlanDocument = HydratedDocument<AiActionPlan>;
export const AiActionPlanSchema = SchemaFactory.createForClass(AiActionPlan);

AiActionPlanSchema.index({ ownerId: 1, conversationId: 1, createdAt: -1 });
