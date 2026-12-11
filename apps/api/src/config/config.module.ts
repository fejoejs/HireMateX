import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  SystemConfig,
  SystemConfigSchema,
} from '../schemas/config';
import { User, UserSchema } from '../schemas/user';
import { Job, JobSchema } from '../schemas/job';
import {
  ExternalBoardJob,
  ExternalBoardJobSchema,
} from '../schemas/externaljob';
import {
  PendingConfirmation,
  PendingConfirmationSchema,
} from '../schemas/confirmation';
import {
  PendingDigest,
  PendingDigestSchema,
} from '../schemas/digest';
import { Application, ApplicationSchema } from '../schemas/application';
import { CrawlLog, CrawlLogSchema } from '../schemas/crawllog';
import { ApiLog, ApiLogSchema } from '../schemas/apilog';
import { Resume, ResumeSchema } from '../schemas/resume';
import { JobMatch, JobMatchSchema } from '../schemas/jobmatch';
import {
  SupportTicket,
  SupportTicketSchema,
} from '../schemas/ticket';

import { SystemConfigService } from './config.service';
import {
  SystemConfigController,
  PublicConfigController,
} from './config.controller';
import { AdminDbService } from './db.service';
import { AdminDbController } from './db.controller';
import { QueueModule } from '../queue/queue.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SystemConfig.name, schema: SystemConfigSchema },
      { name: User.name, schema: UserSchema },
      { name: Job.name, schema: JobSchema },
      { name: ExternalBoardJob.name, schema: ExternalBoardJobSchema },
      { name: PendingConfirmation.name, schema: PendingConfirmationSchema },
      { name: PendingDigest.name, schema: PendingDigestSchema },
      { name: Application.name, schema: ApplicationSchema },
      { name: CrawlLog.name, schema: CrawlLogSchema },
      { name: ApiLog.name, schema: ApiLogSchema },
      { name: Resume.name, schema: ResumeSchema },
      { name: JobMatch.name, schema: JobMatchSchema },
      { name: SupportTicket.name, schema: SupportTicketSchema },
    ]),
    QueueModule,
  ],
  controllers: [
    SystemConfigController,
    PublicConfigController,
    AdminDbController,
  ],
  providers: [SystemConfigService, AdminDbService],
  exports: [SystemConfigService, AdminDbService],
})
export class SystemConfigModule {}
