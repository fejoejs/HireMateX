import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Resume, ResumeSchema } from '../schemas/resume';
import { Job, JobSchema } from '../schemas/job';
import {
  ExternalBoardJob,
  ExternalBoardJobSchema,
} from '../schemas/externaljob';
import { ResumeService } from './resume.service';
import { ResumeController } from './resume.controller';
import { QueueModule } from '../queue/queue.module';
import { AuthModule } from '../auth/auth.module';
import { SystemConfigModule } from '../config/config.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Resume.name, schema: ResumeSchema },
      { name: Job.name, schema: JobSchema },
      { name: ExternalBoardJob.name, schema: ExternalBoardJobSchema },
    ]),
    QueueModule,
    AuthModule,
    SystemConfigModule,
  ],
  providers: [ResumeService],
  controllers: [ResumeController],
})
export class ResumeModule {}
