import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User } from '../schemas/user';
import { Resume } from '../schemas/resume';
import { JobMatch } from '../schemas/jobmatch';
import { Application } from '../schemas/application';
import { SupportTicket } from '../schemas/ticket';
import { PendingConfirmation } from '../schemas/confirmation';
import { PendingDigest } from '../schemas/digest';

@Injectable()
export class UserProfileService {
  constructor(
    @InjectModel(User.name) private userModel: Model<User>,
    @InjectModel(Resume.name) private resumeModel: Model<Resume>,
    @InjectModel(JobMatch.name) private jobMatchModel: Model<JobMatch>,
    @InjectModel(Application.name) private applicationModel: Model<Application>,
    @InjectModel(SupportTicket.name)
    private supportTicketModel: Model<SupportTicket>,
    @InjectModel(PendingConfirmation.name)
    private pendingConfirmationModel: Model<PendingConfirmation>,
    @InjectModel(PendingDigest.name)
    private pendingDigestModel: Model<PendingDigest>,
  ) {}

  private async migrateUserCollections(
    oldClerkId: string,
    newClerkId: string,
  ): Promise<void> {
    if (!oldClerkId || oldClerkId === newClerkId) return;
    console.log(
      `[UserProfileService] Migrating user data from ${oldClerkId} to ${newClerkId}`,
    );
    await Promise.all([
      this.resumeModel.updateMany(
        { userId: oldClerkId },
        { $set: { userId: newClerkId } },
      ),
      this.jobMatchModel.updateMany(
        { userId: oldClerkId },
        { $set: { userId: newClerkId } },
      ),
      this.applicationModel.updateMany(
        { userId: oldClerkId },
        { $set: { userId: newClerkId } },
      ),
      this.supportTicketModel.updateMany(
        { userId: oldClerkId },
        { $set: { userId: newClerkId } },
      ),
      this.pendingConfirmationModel.updateMany(
        { userId: oldClerkId },
        { $set: { userId: newClerkId } },
      ),
      this.pendingDigestModel.updateMany(
        { userId: oldClerkId },
        { $set: { userId: newClerkId } },
      ),
    ]);
  }

  async getProfile(userId: string, decodedToken?: any): Promise<User> {
    let user = await this.userModel.findOne({ clerkId: userId }).exec();
    const tokenEmail = decodedToken?.email
      ? String(decodedToken.email).trim().toLowerCase()
      : '';
    const isTokenEmailVerified = decodedToken?.email_verified === true;

    // Firebase Auto-Sync / Creation
    if (!user && tokenEmail) {
      if (isTokenEmailVerified) {
        user = await this.userModel.findOne({ email: tokenEmail }).exec();
      }

      if (!user) {
        user = new this.userModel({
          clerkId: userId,
          email: tokenEmail,
          name: decodedToken.name || tokenEmail.split('@')[0],
          avatarUrl: decodedToken.picture || null,
          isEmailVerified: isTokenEmailVerified,
        });
      } else {
        if (user.clerkId !== userId) {
          const oldClerkId = user.clerkId;
          user.clerkId = userId;
          await this.migrateUserCollections(oldClerkId, userId);
        }

        if (!user.avatarUrl && decodedToken.picture) {
          user.avatarUrl = decodedToken.picture;
        }
      }
      await user.save();
    } else if (user && decodedToken) {
      let modified = false;
      if (!user.avatarUrl && decodedToken.picture) {
        user.avatarUrl = decodedToken.picture;
        modified = true;
      }
      if (!user.name && decodedToken.name) {
        user.name = decodedToken.name;
        modified = true;
      }
      if (modified) {
        await user.save();
      }
    }

    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async updateProfile(
    userId: string,
    body: any,
    decodedToken?: any,
  ): Promise<User> {
    let user = await this.userModel.findOne({ clerkId: userId }).exec();
    const tokenEmail = decodedToken?.email
      ? String(decodedToken.email).trim().toLowerCase()
      : '';
    const isTokenEmailVerified = decodedToken?.email_verified === true;

    // Firebase Migration only when token email is verified
    if (!user && tokenEmail && isTokenEmailVerified) {
      user = await this.userModel.findOne({ email: tokenEmail }).exec();
      if (user) {
        const oldClerkId = user.clerkId;
        user.clerkId = userId;
        await user.save();
        await this.migrateUserCollections(oldClerkId, userId);
      }
    }

    const candidateFields: Record<string, any> = {
      name: typeof body?.name === 'string' ? body.name.trim() : undefined,
      location:
        typeof body?.location === 'string' ? body.location.trim() : undefined,
      avatarUrl: body?.avatarUrl,
      emailNotificationsEnabled:
        typeof body?.emailNotificationsEnabled === 'boolean'
          ? body.emailNotificationsEnabled
          : undefined,
      telegramNotificationsEnabled:
        typeof body?.telegramNotificationsEnabled === 'boolean'
          ? body.telegramNotificationsEnabled
          : undefined,
      telegramUsername:
        typeof body?.telegramUsername === 'string'
          ? body.telegramUsername.trim()
          : undefined,
      notifyMatchThreshold:
        typeof body?.notifyMatchThreshold === 'number'
          ? body.notifyMatchThreshold
          : undefined,
    };

    const setPayload: Record<string, any> = {};
    for (const [k, v] of Object.entries(candidateFields)) {
      if (v !== undefined) setPayload[k] = v;
    }

    if (tokenEmail) {
      setPayload.email = tokenEmail;
    } else if (!user) {
      throw new BadRequestException(
        'Cannot create user profile without a verified email address.',
      );
    }

    return this.userModel
      .findOneAndUpdate(
        { clerkId: userId },
        { $set: setPayload },
        { new: true, upsert: true },
      )
      .exec();
  }
}
