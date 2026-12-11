import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

@Schema({ timestamps: true })
export class Resume extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true })
  originalFileName: string;

  @Prop({ type: Buffer })
  fileBuffer?: Buffer;

  @Prop()
  mimeType?: string;

  @Prop({ type: MongooseSchema.Types.Mixed })
  parsedProfile?: any;

  @Prop({ type: Boolean, default: false })
  isAtsCheckOnly?: boolean;

  @Prop({ type: Number })
  atsScore?: number;

  @Prop({ type: MongooseSchema.Types.Mixed })
  atsAnalysis?: any;
}

export const ResumeSchema = SchemaFactory.createForClass(Resume);
