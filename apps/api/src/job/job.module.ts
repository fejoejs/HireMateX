import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Job, JobSchema } from '../schemas/job';
import { JobMatch, JobMatchSchema } from '../schemas/jobmatch';
import { User, UserSchema } from '../schemas/user';
import {
  SystemConfig,
  SystemConfigSchema,
} from '../schemas/config';
import { Resume, ResumeSchema } from '../schemas/resume';
import { Application, ApplicationSchema } from '../schemas/application';
import { JobService } from './job.service';
import { JobController } from './job.controller';
import { QueueModule } from '../queue/queue.module';
import { AuthModule } from '../auth/auth.module';
import { SystemConfigModule } from '../config/config.module';
import { AdminGuard } from '../auth/adminguard';
import { WorkerOrAdminGuard } from '../auth/workerguard';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Job.name, schema: JobSchema },
      { name: JobMatch.name, schema: JobMatchSchema },
      { name: User.name, schema: UserSchema },
      { name: SystemConfig.name, schema: SystemConfigSchema },
      { name: Resume.name, schema: ResumeSchema },
      { name: Application.name, schema: ApplicationSchema },
    ]),
    QueueModule,
    AuthModule,
    SystemConfigModule,
  ],
  providers: [JobService, AdminGuard, WorkerOrAdminGuard],
  controllers: [JobController],
})
export class JobModule {}
