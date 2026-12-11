import {
  Injectable,
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as crypto from 'crypto';
import { User } from '../schemas/user';
import { OtpVerification } from '../schemas/otp';
import { EmailService } from '@ai-copilot/utils';
import { SystemConfigService } from '../config/config.service';

@Injectable()
export class NotificationService {
  constructor(
    @InjectModel(User.name) private userModel: Model<User>,
    @InjectModel(OtpVerification.name) private otpModel: Model<OtpVerification>,
    private configService: SystemConfigService,
  ) {}

  private escapeHtml(str: string): string {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Resolve live EmailService config from DB
   */
  private async getDynamicEmailService(): Promise<EmailService> {
    const smtpHost = await this.configService.get('SMTP_HOST');
    const smtpPortRaw = await this.configService.get('SMTP_PORT');
    const smtpPort = smtpPortRaw ? parseInt(smtpPortRaw, 10) : undefined;
    const smtpUser = await this.configService.get('SMTP_USER');
    const smtpPass = await this.configService.get('SMTP_PASS');
    const fromName = await this.configService.get('EMAIL_FROM_NAME');
    const fromEmail = await this.configService.get('EMAIL_FROM_ADDRESS');

    return new EmailService({
      smtpHost,
      smtpPort,
      smtpUser,
      smtpPass,
      fromName,
      fromEmail,
    });
  }

  /**
   * Generate a cryptographically secure 6-digit OTP code
   */
  private generateOtp(): string {
    return crypto.randomInt(100000, 1000000).toString();
  }

  private getMasterAdminEmail(): string {
    return (process.env.MASTER_ADMIN_EMAIL || '').trim().toLowerCase();
  }

  private checkOtpSendRateLimit(
    lastSentAt?: Date,
    sendWindowStart?: Date,
    sendCount = 0,
  ): { nextWindowStart: Date; nextSendCount: number } {
    const now = Date.now();
    if (lastSentAt && now - new Date(lastSentAt).getTime() < 30 * 1000) {
      throw new HttpException(
        'Please wait at least 30 seconds before requesting another verification code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const windowMs = 15 * 60 * 1000;
    const windowValid =
      sendWindowStart && now - new Date(sendWindowStart).getTime() < windowMs;
    const currentCount = windowValid ? sendCount : 0;
    if (currentCount >= 5) {
      throw new HttpException(
        'Too many verification code requests. Please try again in 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return {
      nextWindowStart: windowValid ? new Date(sendWindowStart) : new Date(now),
      nextSendCount: currentCount + 1,
    };
  }

  // ── Email OTP ──────────────────────────────────────────────

  private async getOrCreateUser(
    clerkId: string,
    userEmail?: string,
  ): Promise<User> {
    const normalizedEmail = userEmail ? userEmail.trim().toLowerCase() : '';
    let user = await this.userModel.findOne({ clerkId }).exec();

    if (!user && normalizedEmail) {
      user = await this.userModel.findOne({ email: normalizedEmail }).exec();
      if (user && user.clerkId !== clerkId) {
        user.clerkId = clerkId;
        await user.save();
      }
    }

    if (!user) {
      if (!normalizedEmail) {
        throw new BadRequestException(
          'Email address is required to initialize verification.',
        );
      }
      let isEmailVerified = false;
      const otpRecord = await this.otpModel
        .findOne({ email: normalizedEmail, verified: true })
        .exec();
      if (otpRecord) {
        isEmailVerified = true;
      }

      const masterEmail = this.getMasterAdminEmail();
      const isAdmin = Boolean(masterEmail) && normalizedEmail === masterEmail;
      user = new this.userModel({
        clerkId,
        email: normalizedEmail,
        name: normalizedEmail.split('@')[0] || 'User',
        role: isAdmin ? 'admin' : 'user',
        isEmailVerified,
      });
      await user.save();
    } else {
      const masterEmail = this.getMasterAdminEmail();
      const isAdminEmail =
        Boolean(masterEmail) &&
        (user.email || '').trim().toLowerCase() === masterEmail;
      if (isAdminEmail && user.role !== 'admin') {
        user.role = 'admin';
        await user.save();
      }
    }
    return user;
  }

  async sendEmailOtp(
    userId: string,
    requestedEmail?: string,
  ): Promise<{ message: string }> {
    const cleanRequested = requestedEmail
      ? requestedEmail.trim().toLowerCase()
      : undefined;
    const user = await this.getOrCreateUser(userId, cleanRequested);

    const targetEmail = (user.email || cleanRequested || '')
      .trim()
      .toLowerCase();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      throw new BadRequestException('A valid email address is required.');
    }

    if (
      user.emailOtpLastSentAt &&
      Date.now() - new Date(user.emailOtpLastSentAt).getTime() < 30 * 1000
    ) {
      throw new HttpException(
        'Please wait at least 30 seconds before requesting another verification code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const otp = this.generateOtp();
    const expires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    user.emailOtp = otp;
    user.emailOtpExpires = expires;
    user.emailOtpAttempts = 0;
    user.emailOtpLastSentAt = new Date();
    await user.save();

    const emailService = await this.getDynamicEmailService();
    await emailService.sendOtp(targetEmail, otp);

    return { message: 'Verification code sent to your email.' };
  }

  async verifyEmailOtp(
    userId: string,
    otp: string,
    fallbackEmail?: string,
  ): Promise<{ verified: boolean; message: string }> {
    const user = await this.getOrCreateUser(userId, fallbackEmail);

    if (!user.emailOtp || !user.emailOtpExpires) {
      return {
        verified: false,
        message: 'No OTP was requested. Please request a new code.',
      };
    }

    if (new Date() > user.emailOtpExpires) {
      user.emailOtp = undefined;
      user.emailOtpExpires = undefined;
      await user.save();
      return {
        verified: false,
        message: 'OTP expired. Please request a new code.',
      };
    }

    if ((user.emailOtpAttempts || 0) >= 5) {
      user.emailOtp = undefined;
      user.emailOtpExpires = undefined;
      user.emailOtpAttempts = 0;
      await user.save();
      return {
        verified: false,
        message: 'Too many invalid attempts. Please request a new code.',
      };
    }

    if (user.emailOtp !== otp.trim()) {
      user.emailOtpAttempts = (user.emailOtpAttempts || 0) + 1;
      await user.save();
      return { verified: false, message: 'Invalid code. Please try again.' };
    }

    user.isEmailVerified = true;
    user.emailOtp = undefined;
    user.emailOtpExpires = undefined;
    user.emailOtpAttempts = 0;
    await user.save();

    try {
      const { getAuth } = require('firebase-admin/auth');
      await getAuth().updateUser(userId, { emailVerified: true });
    } catch (err) {
      console.error(
        '[NotificationService] Failed to update Firebase emailVerified status:',
        err,
      );
    }

    return { verified: true, message: 'Email verified successfully!' };
  }

  // ── Pre-Signup Email OTP ───────────────────────────────────

  async sendSignupOtp(email: string): Promise<{ message: string }> {
    if (!email) throw new BadRequestException('Email is required');
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new BadRequestException('Please enter a valid email address.');
    }

    // Check if user already exists in DB
    const existingDbUser = await this.userModel
      .findOne({ email: cleanEmail })
      .exec();
    if (existingDbUser) {
      throw new ConflictException(
        'An account with this email already exists. Please sign in instead.',
      );
    }

    // Check if user already exists in Firebase
    try {
      const { getAuth } = require('firebase-admin/auth');
      const fbUser = await getAuth().getUserByEmail(cleanEmail);
      if (fbUser) {
        throw new ConflictException(
          'An account with this email already exists. Please sign in instead.',
        );
      }
    } catch (err: any) {
      if (err instanceof ConflictException) {
        throw err;
      }
      if (err?.code !== 'auth/user-not-found') {
        console.error('[NotificationService] Firebase lookup failed:', err);
        throw new BadRequestException(
          'Failed to verify account availability. Please try again.',
        );
      }
    }

    const existingOtp = await this.otpModel.findOne({ email: cleanEmail }).exec();
    const { nextWindowStart, nextSendCount } = this.checkOtpSendRateLimit(
      existingOtp?.lastSentAt,
      existingOtp?.sendWindowStart,
      existingOtp?.sendCount || 0,
    );

    const otp = this.generateOtp();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await this.otpModel.findOneAndUpdate(
      { email: cleanEmail },
      {
        otp,
        expiresAt,
        verified: false,
        attempts: 0,
        lastSentAt: new Date(),
        sendWindowStart: nextWindowStart,
        sendCount: nextSendCount,
      },
      { upsert: true, new: true },
    );

    const emailService = await this.getDynamicEmailService();
    await emailService.sendOtp(cleanEmail, otp);

    return { message: 'Verification code sent to your email.' };
  }

  async verifySignupOtp(
    email: string,
    otp: string,
  ): Promise<{ verified: boolean; message: string }> {
    if (!email || !otp) {
      return { verified: false, message: 'Email and OTP are required.' };
    }
    const cleanEmail = email.trim().toLowerCase();

    const record = await this.otpModel.findOne({ email: cleanEmail }).exec();
    if (!record) {
      return {
        verified: false,
        message: 'No OTP was requested. Please request a new code.',
      };
    }

    if (new Date() > record.expiresAt) {
      await this.otpModel.deleteOne({ email: cleanEmail });
      return {
        verified: false,
        message: 'OTP expired. Please request a new code.',
      };
    }

    if ((record.attempts || 0) >= 5) {
      await this.otpModel.deleteOne({ email: cleanEmail });
      return {
        verified: false,
        message: 'Too many invalid attempts. Please request a new code.',
      };
    }

    if (record.otp !== otp.trim()) {
      await this.otpModel.updateOne(
        { email: cleanEmail },
        { $inc: { attempts: 1 } },
      );
      return {
        verified: false,
        message:
          'Invalid verification code. Please check your email and try again.',
      };
    }

    record.verified = true;
    record.attempts = 0;
    await record.save();

    return { verified: true, message: 'Email verified successfully!' };
  }

  // ── Forgot Password OTP ─────────────────────────────────────

  async forgotPasswordSendOtp(email: string): Promise<{ message: string }> {
    if (!email) throw new BadRequestException('Email is required');
    const cleanEmail = email.trim().toLowerCase();

    try {
      const { getAuth } = require('firebase-admin/auth');
      await getAuth().getUserByEmail(cleanEmail);
    } catch (err: any) {
      if (err.code === 'auth/user-not-found') {
        throw new NotFoundException(
          'No account found with this email address.',
        );
      }
      throw new BadRequestException('Failed to verify user.');
    }

    const existingOtp = await this.otpModel.findOne({ email: cleanEmail }).exec();
    const { nextWindowStart, nextSendCount } = this.checkOtpSendRateLimit(
      existingOtp?.lastSentAt,
      existingOtp?.sendWindowStart,
      existingOtp?.sendCount || 0,
    );

    const otp = this.generateOtp();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await this.otpModel.findOneAndUpdate(
      { email: cleanEmail },
      {
        otp,
        expiresAt,
        verified: false,
        attempts: 0,
        lastSentAt: new Date(),
        sendWindowStart: nextWindowStart,
        sendCount: nextSendCount,
      },
      { upsert: true, new: true },
    );

    const emailService = await this.getDynamicEmailService();
    await emailService.sendForgotPasswordOtp(cleanEmail, otp);

    return { message: 'Password reset code sent to your email.' };
  }

  async forgotPasswordVerifyOtp(
    email: string,
    otp: string,
  ): Promise<{ verified: boolean; message: string }> {
    return this.verifySignupOtp(email, otp);
  }

  async forgotPasswordReset(
    email: string,
    otp: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    if (!newPassword || newPassword.length < 6) {
      throw new BadRequestException('Password must be at least 6 characters.');
    }

    const cleanEmail = email.trim().toLowerCase();
    const verification = await this.verifySignupOtp(cleanEmail, otp);
    if (!verification.verified) {
      throw new BadRequestException(verification.message);
    }

    try {
      const { getAuth } = require('firebase-admin/auth');
      const user = await getAuth().getUserByEmail(cleanEmail);
      await getAuth().updateUser(user.uid, { password: newPassword });

      await this.otpModel.deleteOne({ email: cleanEmail });

      return { message: 'Password updated successfully. You can now log in.' };
    } catch (err: any) {
      console.error('[NotificationService] Forgot password reset failed:', err);
      throw new BadRequestException(
        err.message || 'Failed to update password.',
      );
    }
  }

  async getVerificationStatus(
    userId: string,
    firebaseVerified?: boolean,
    email?: string,
  ): Promise<{
    emailVerified: boolean;
    telegramVerified: boolean;
    telegramBotUsername?: string;
  }> {
    const user = await this.getOrCreateUser(userId, email);

    if (firebaseVerified && !user.isEmailVerified) {
      user.isEmailVerified = true;
      await user.save();
    }

    if (!user.isEmailVerified && user.email) {
      const otpRecord = await this.otpModel
        .findOne({ email: user.email })
        .exec();
      if (otpRecord && otpRecord.verified) {
        user.isEmailVerified = true;
        await user.save();
        await this.otpModel.deleteOne({ email: user.email });
      }
    }

    if (user.isEmailVerified && !firebaseVerified) {
      try {
        const { getAuth } = require('firebase-admin/auth');
        await getAuth().updateUser(userId, { emailVerified: true });
      } catch (err) {
        console.error(
          '[NotificationService] Failed to sync emailVerified to Firebase:',
          err,
        );
      }
    }

    const botUsername =
      (await this.configService.get('TELEGRAM_BOT_USERNAME')) || '';

    return {
      emailVerified: user.isEmailVerified || false,
      telegramVerified: user.isTelegramVerified || false,
      telegramBotUsername: botUsername,
    };
  }

  async sendSupportTicketConfirmation(
    email: string,
    ticketId: string,
    subject: string,
  ): Promise<any> {
    const emailService = await this.getDynamicEmailService();
    const safeTicketId = this.escapeHtml(ticketId);
    const safeSubject = this.escapeHtml(subject);
    const inner = `
      <p style="color: #fafafa; font-size: 14px; margin: 0 0 12px;">Hello,</p>
      <p style="color: #a1a1aa; font-size: 13px; margin: 0 0 10px;">
        We have successfully received your support ticket <strong>#${safeTicketId}</strong>
        with the subject: "<strong>${safeSubject}</strong>".
      </p>
      <p style="color: #a1a1aa; font-size: 13px; margin: 0 0 24px;">
        Our support team has been notified and is currently reviewing your request.
        We will get back to you shortly.
      </p>
      <div style="border-top: 1px solid rgba(255,255,255,0.08); padding-top: 16px; text-align: center;">
        <p style="color: #71717a; font-size: 11px; margin: 0;">
          This is an automated receipt from HireMateX Support. Please do not reply directly to this message.
        </p>
      </div>
    `;
    return emailService.sendGenericEmail(
      email,
      `Support Ticket Received: ${subject}`,
      emailService.wrapWithBrandedHeader(inner),
    );
  }

  async sendSupportTicketReply(
    email: string,
    ticketId: string,
    subject: string,
    reply: string,
  ): Promise<any> {
    const emailService = await this.getDynamicEmailService();
    const safeTicketId = this.escapeHtml(ticketId);
    const safeSubject = this.escapeHtml(subject);
    const safeReply = this.escapeHtml(reply);
    const inner = `
      <p style="color: #fafafa; font-size: 14px; margin: 0 0 12px;">
        An administrator has replied to your support ticket <strong>#${safeTicketId}</strong> ("${safeSubject}"):
      </p>
      <div style="background: #18181b; border-radius: 12px; padding: 16px; margin: 16px 0; border: 1px solid rgba(168, 85, 247, 0.2);">
        <p style="color: #fafafa; font-size: 13px; margin: 0; white-space: pre-wrap;">${safeReply}</p>
      </div>
      <p style="color: #71717a; font-size: 12px; text-align: center;">Visit your dashboard to reply or close the ticket.</p>
    `;
    return emailService.sendGenericEmail(
      email,
      `New Support Ticket Reply: ${subject}`,
      emailService.wrapWithBrandedHeader(inner),
    );
  }
}
