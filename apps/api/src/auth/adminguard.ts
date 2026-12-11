import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User } from '../schemas/user';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(@InjectModel(User.name) private userModel: Model<User>) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const clerkUser = request.user;
    if (!clerkUser) {
      throw new ForbiddenException('Access denied. Authentication required.');
    }

    const userUid = clerkUser.uid || clerkUser.sub || '';
    const email = (clerkUser.email || '').trim().toLowerCase();
    const isVerifiedEmail = clerkUser.email_verified === true;

    let dbUser = await this.userModel
      .findOne({
        $or: [
          ...(userUid ? [{ clerkId: userUid }] : []),
          ...(email && isVerifiedEmail ? [{ email }] : []),
        ],
      })
      .exec();

    const masterAdminEmail = (process.env.MASTER_ADMIN_EMAIL || '')
      .trim()
      .toLowerCase();
    const isTargetAdmin =
      Boolean(masterAdminEmail) &&
      Boolean(email) &&
      isVerifiedEmail &&
      email === masterAdminEmail;

    if (isTargetAdmin && userUid) {
      if (!dbUser || dbUser.role !== 'admin') {
        try {
          if (!dbUser) {
            dbUser = new this.userModel({
              clerkId: userUid,
              email,
              name: clerkUser.name || 'Admin User',
              role: 'admin',
              isEmailVerified: true,
            });
          } else {
            dbUser.role = 'admin';
          }
          await dbUser.save();
        } catch (e) {
          console.error('[AdminGuard] Sync admin user error:', e);
        }
      }
      return true;
    }

    const isAdmin = dbUser?.role === 'admin';

    if (!isAdmin) {
      throw new ForbiddenException('Access denied. Admin role required.');
    }
    return true;
  }
}
