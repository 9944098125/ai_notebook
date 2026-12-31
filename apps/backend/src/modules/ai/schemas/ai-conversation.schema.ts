import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { type HydratedDocument, Types } from 'mongoose';

import { AI_MAX_CONVERSATION_TITLE_LENGTH, AI_SCOPES, type AiScope } from '../ai.constants';

@Schema({ _id: false })
export class AiConversationContextRefs {
  @Prop({ type: [String], default: [] })
  topicIds!: string[];

  @Prop({ type: [String], default: [] })
  notebookIds!: string[];

  @Prop({ type: [String], default: [] })
  pageIds!: string[];
}

export const AiConversationContextRefsSchema =
  SchemaFactory.createForClass(AiConversationContextRefs);

@Schema({
  timestamps: true,
  collection: 'ai_conversations',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.__v;
      return ret;
    },
  },
})
export class AiConversation {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: String, enum: AI_SCOPES, default: 'global' })
  scope!: AiScope;

  @Prop({ type: Types.ObjectId, ref: 'Notebook', default: null })
  notebookId!: Types.ObjectId | null;

  @Prop({
    type: String,
    required: true,
    trim: true,
    default: 'New conversation',
    maxlength: AI_MAX_CONVERSATION_TITLE_LENGTH,
  })
  title!: string;

  @Prop({
    type: AiConversationContextRefsSchema,
    default: () => ({ topicIds: [], notebookIds: [], pageIds: [] }),
  })
  contextRefs!: AiConversationContextRefs;

  @Prop({ type: Number, default: 0, min: 0 })
  messageCount!: number;

  @Prop({ type: Date, default: () => new Date() })
  lastMessageAt!: Date;

  createdAt!: Date;
  updatedAt!: Date;
}

export type AiConversationDocument = HydratedDocument<AiConversation>;
export const AiConversationSchema = SchemaFactory.createForClass(AiConversation);

AiConversationSchema.index({ ownerId: 1, scope: 1, notebookId: 1, lastMessageAt: -1, _id: -1 });
