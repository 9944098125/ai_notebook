import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

import { AI_TASK_TYPES, type AiTaskType } from '../ai.constants';

@Schema({ _id: false })
export class AiMessageUsage {
  @Prop({ type: Number, required: true, min: 0 })
  promptTokens!: number;

  @Prop({ type: Number, required: true, min: 0 })
  completionTokens!: number;

  @Prop({ type: Number, required: true, min: 0 })
  totalTokens!: number;
}

export const AiMessageUsageSchema = SchemaFactory.createForClass(AiMessageUsage);

@Schema({
  timestamps: true,
  collection: 'ai_messages',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.__v;
      return ret;
    },
  },
})
export class AiMessage {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'AiConversation', required: true, index: true })
  conversationId!: Types.ObjectId;

  @Prop({ type: String, enum: ['user', 'assistant'], required: true })
  role!: 'user' | 'assistant';

  @Prop({ type: String, enum: AI_TASK_TYPES, default: 'chat' })
  taskType!: AiTaskType;

  @Prop({ type: String, required: true })
  content!: string;

  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  structuredData!: Record<string, unknown> | null;

  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  contextDisclosure!: Record<string, unknown> | null;

  @Prop({ type: String, default: null })
  model!: string | null;

  @Prop({ type: AiMessageUsageSchema, default: null })
  usage!: AiMessageUsage | null;

  @Prop({ type: Number, default: null })
  durationMs!: number | null;

  createdAt!: Date;
  updatedAt!: Date;
}

export type AiMessageDocument = HydratedDocument<AiMessage>;
export const AiMessageSchema = SchemaFactory.createForClass(AiMessage);

AiMessageSchema.index({ ownerId: 1, conversationId: 1, createdAt: 1, _id: 1 });
