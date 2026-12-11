import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from '../schemas/user';
import { Resume, ResumeSchema } from '../schemas/resume';
import { JobMatch, JobMatchSchema } from '../schemas/jobmatch';
import { Application, ApplicationSchema } from '../schemas/application';
import {
  SupportTicket,
  SupportTicketSchema,
} from '../schemas/ticket';
import {
  PendingConfirmation,
  PendingConfirmationSchema,
} from '../schemas/confirmation';
import {
  PendingDigest,
  PendingDigestSchema,
} from '../schemas/digest';
import { UserProfileController } from './user.controller';
import { UserProfileService } from './user.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Resume.name, schema: ResumeSchema },
      { name: JobMatch.name, schema: JobMatchSchema },
      { name: Application.name, schema: ApplicationSchema },
      { name: SupportTicket.name, schema: SupportTicketSchema },
      { name: PendingConfirmation.name, schema: PendingConfirmationSchema },
      { name: PendingDigest.name, schema: PendingDigestSchema },
    ]),
    AuthModule,
  ],
  controllers: [UserProfileController],
  providers: [UserProfileService],
  exports: [UserProfileService],
})
export class UserProfileModule {}
