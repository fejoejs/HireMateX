import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { FirebaseAuthGuard } from './authguard';
import { GetUserId } from './userid';
import { NotificationService } from '../notification/notification.service';

@Controller('auth')
export class VerificationController {
  constructor(private readonly notificationService: NotificationService) {}

  private requireString(val: unknown, field: string): string {
    if (typeof val !== 'string' || !val.trim()) {
      throw new BadRequestException(`${field} is required`);
    }
    return val.trim();
  }

  @Get('status')
  @UseGuards(FirebaseAuthGuard)
  async getVerificationStatus(@GetUserId() userId: string, @Req() req: any) {
    return this.notificationService.getVerificationStatus(
      userId,
      req.user?.email_verified,
      req.user?.email,
    );
  }

  // ── Pre-Signup Email OTP (Public) ──────────────────────────

  @Post('signup-send-otp')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async signupSendOtp(@Body('email') email: unknown) {
    return this.notificationService.sendSignupOtp(
      this.requireString(email, 'Email'),
    );
  }

  @Post('signup-verify-otp')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async signupVerifyOtp(
    @Body('email') email: unknown,
    @Body('otp') otp: unknown,
  ) {
    return this.notificationService.verifySignupOtp(
      this.requireString(email, 'Email'),
      this.requireString(otp, 'OTP'),
    );
  }

  // ── Forgot Password Email OTP (Public) ─────────────────────

  @Post('forgot-password-send-otp')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async forgotPasswordSendOtp(@Body('email') email: unknown) {
    return this.notificationService.forgotPasswordSendOtp(
      this.requireString(email, 'Email'),
    );
  }

  @Post('forgot-password-verify-otp')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async forgotPasswordVerifyOtp(
    @Body('email') email: unknown,
    @Body('otp') otp: unknown,
  ) {
    return this.notificationService.forgotPasswordVerifyOtp(
      this.requireString(email, 'Email'),
      this.requireString(otp, 'OTP'),
    );
  }

  @Post('forgot-password-reset')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async forgotPasswordReset(
    @Body('email') email: unknown,
    @Body('otp') otp: unknown,
    @Body('newPassword') newPassword: unknown,
  ) {
    return this.notificationService.forgotPasswordReset(
      this.requireString(email, 'Email'),
      this.requireString(otp, 'OTP'),
      this.requireString(newPassword, 'New password'),
    );
  }

  // ── Email OTP ──────────────────────────────────────────────

  @Post('send-email-otp')
  @UseGuards(FirebaseAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async sendEmailOtp(
    @GetUserId() userId: string,
    @Req() req: any,
    @Body('email') email?: unknown,
  ) {
    const tokenEmail =
      typeof req.user?.email === 'string' ? req.user.email.trim() : undefined;
    const requested =
      typeof email === 'string' && email.trim() ? email.trim() : undefined;
    // Always bind verification OTP to the authenticated user's Firebase email when present
    return this.notificationService.sendEmailOtp(
      userId,
      tokenEmail || requested,
    );
  }

  @Post('verify-email-otp')
  @UseGuards(FirebaseAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async verifyEmailOtp(
    @GetUserId() userId: string,
    @Req() req: any,
    @Body('otp') otp: unknown,
  ) {
    return this.notificationService.verifyEmailOtp(
      userId,
      this.requireString(otp, 'OTP'),
      req.user?.email,
    );
  }
}
