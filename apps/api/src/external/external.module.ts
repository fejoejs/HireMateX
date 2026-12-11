import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExternalBoardService } from './external.service';
import { ExternalBoardController } from './external.controller';
import {
  ExternalBoardJob,
  ExternalBoardJobSchema,
} from '../schemas/externaljob';
import {
  PendingConfirmation,
  PendingConfirmationSchema,
} from '../schemas/confirmation';
import { Application, ApplicationSchema } from '../schemas/application';
import { User, UserSchema } from '../schemas/user';
import { QueueModule } from '../queue/queue.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ExternalBoardJob.name, schema: ExternalBoardJobSchema },
      { name: PendingConfirmation.name, schema: PendingConfirmationSchema },
      { name: Application.name, schema: ApplicationSchema },
      { name: User.name, schema: UserSchema },
    ]),
    QueueModule,
    AuthModule,
  ],
  providers: [ExternalBoardService],
  controllers: [ExternalBoardController],
  exports: [ExternalBoardService],
})
export class ExternalBoardModule {}
