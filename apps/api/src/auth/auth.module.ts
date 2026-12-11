import { Module } from '@nestjs/common';
import { FirebaseAuthGuard } from './authguard';

@Module({
  providers: [FirebaseAuthGuard],
  exports: [FirebaseAuthGuard],
})
export class AuthModule {}
