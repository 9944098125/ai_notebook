import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

@Schema({
  timestamps: true,
  collection: 'sessions',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.refreshTokenHash;
      delete ret.csrfTokenHash;
      delete ret.__v;
      return ret;
    },
  },
})
export class Session {
  @Prop({ required: true, unique: true, index: true })
  sessionId!: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, select: false })
  refreshTokenHash!: string;

  @Prop({ required: true, select: false })
  csrfTokenHash!: string;

  @Prop({ required: true, type: Date })
  expiresAt!: Date;

  @Prop({ required: true, type: Date, default: () => new Date() })
  lastUsedAt!: Date;

  @Prop({ type: Date, default: null })
  revokedAt!: Date | null;

  @Prop({ type: String, maxlength: 64 })
  revokedReason?: string;

  @Prop({ type: String, maxlength: 256 })
  userAgent?: string;

  @Prop({ type: String, maxlength: 64 })
  ipAddress?: string;

  @Prop({ type: Boolean, default: false })
  rememberMe!: boolean;

  createdAt!: Date;
  updatedAt!: Date;
}

export type SessionDocument = HydratedDocument<Session>;
export const SessionSchema = SchemaFactory.createForClass(Session);
// MongoDB TTL cleanup removes expired session records automatically.
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
SessionSchema.index({ userId: 1, revokedAt: 1 });
