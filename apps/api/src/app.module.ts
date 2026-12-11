import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { QueueModule } from './queue/queue.module';
import { ResumeModule } from './resume/resume.module';
import { JobModule } from './job/job.module';
import { ApplicationModule } from './application/application.module';
import { NotificationModule } from './notification/notification.module';
import { VerificationController } from './auth/otp.controller';
import { SystemConfigModule } from './config/config.module';
import { UserProfileModule } from './user/user.module';
import { SupportModule } from './support/support.module';
import { ExternalBoardModule } from './external/external.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRoot(
      (() => {
        const uri = process.env.MONGODB_URI;
        if (
          !uri &&
          (process.env.VERCEL || process.env.NODE_ENV === 'production')
        ) {
          throw new Error('MONGODB_URI environment variable is required');
        }
        return uri || 'mongodb://localhost:27017/ai_job_copilot';
      })(),
      {
        writeConcern: { w: 'majority', j: true }, // wait for majority replica ack before returning
        readPreference: 'primary', // always read from primary, never a stale secondary
      },
    ),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),
    AuthModule,
    QueueModule,
    ResumeModule,
    JobModule,
    ApplicationModule,
    NotificationModule,
    SystemConfigModule,
    UserProfileModule,
    SupportModule,
    ExternalBoardModule,
  ],
  controllers: [AppController, VerificationController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
