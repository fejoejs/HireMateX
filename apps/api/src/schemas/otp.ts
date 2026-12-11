import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true })
export class OtpVerification extends Document {
  @Prop({ required: true, index: true })
  email: string;

  @Prop({ required: true })
  otp: string;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ default: false })
  verified: boolean;

  @Prop({ default: 0 })
  attempts: number;

  @Prop({ type: Date })
  lastSentAt?: Date;

  @Prop({ default: 0 })
  sendCount: number;

  @Prop({ type: Date })
  sendWindowStart?: Date;
}

export const OtpVerificationSchema =
  SchemaFactory.createForClass(OtpVerification);

// Automatically delete expired documents (TTL index)
OtpVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
