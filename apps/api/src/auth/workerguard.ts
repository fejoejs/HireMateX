import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { FirebaseAuthGuard } from './authguard';
import { AdminGuard } from './adminguard';

@Injectable()
export class WorkerOrAdminGuard implements CanActivate {
  constructor(
    private readonly firebaseAuthGuard: FirebaseAuthGuard,
    private readonly adminGuard: AdminGuard,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const workerHeader = request.headers['x-worker-secret'];
    const expectedSecret = process.env.WORKER_SECRET;

    if (typeof workerHeader === 'string' && expectedSecret) {
      const workerBuf = Buffer.from(workerHeader);
      const expectedBuf = Buffer.from(expectedSecret);
      if (
        workerBuf.length === expectedBuf.length &&
        crypto.timingSafeEqual(workerBuf, expectedBuf)
      ) {
        return true;
      }
    }

    const authed = await this.firebaseAuthGuard.canActivate(context);
    if (!authed) return false;
    return this.adminGuard.canActivate(context);
  }
}
