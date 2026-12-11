import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { FirebaseAuthGuard } from '../auth/authguard';
import { AdminGuard } from '../auth/adminguard';
import { GetUserId } from '../auth/userid';
import { SupportService } from './support.service';

@Controller()
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post('support')
  @UseGuards(FirebaseAuthGuard)
  async createTicket(
    @GetUserId() userId: string,
    @Req() req: any,
    @Body()
    body: {
      subject?: string;
      message?: string;
      category?: string;
      email?: string;
    },
  ) {
    if (!body?.subject?.trim() || !body?.message?.trim()) {
      throw new BadRequestException('Subject and message are required.');
    }
    const allowedCategories = ['Bug', 'Feature Request', 'Query', 'Suggestion'];
    const rawCategory =
      typeof body.category === 'string' ? body.category.trim() : '';
    if (rawCategory && !allowedCategories.includes(rawCategory)) {
      throw new BadRequestException(
        `Invalid category. Allowed categories: ${allowedCategories.join(', ')}`,
      );
    }
    const category = rawCategory || 'Query';
    const userEmail =
      (typeof req.user?.email === 'string' && req.user.email.trim()) ||
      (typeof body.email === 'string' && body.email.trim()) ||
      '';
    return this.supportService.createTicket(userId, userEmail, {
      subject: body.subject.trim(),
      message: body.message.trim(),
      category,
    });
  }

  @Get('support/my-tickets')
  @UseGuards(FirebaseAuthGuard)
  async getMyTickets(@GetUserId() userId: string) {
    return this.supportService.getMyTickets(userId);
  }

  @Get('support/notifications')
  @UseGuards(FirebaseAuthGuard)
  async getNotifications(@GetUserId() userId: string) {
    const count = await this.supportService.getUnreadRepliesCount(userId);
    return { count };
  }

  @Put('support/notifications/read')
  @UseGuards(FirebaseAuthGuard)
  async markAsRead(@GetUserId() userId: string) {
    await this.supportService.markRepliesAsRead(userId);
    return { success: true };
  }

  // --- Admin Methods ---

  @Get('admin/tickets')
  @UseGuards(FirebaseAuthGuard, AdminGuard)
  async getAllTickets() {
    return this.supportService.getAllTickets();
  }

  @Post('admin/tickets/:id/reply')
  @UseGuards(FirebaseAuthGuard, AdminGuard)
  async replyToTicket(@Param('id') id: string, @Body('reply') reply: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid ticket ID');
    }
    if (typeof reply !== 'string' || !reply.trim()) {
      throw new BadRequestException('Reply message is required');
    }
    return this.supportService.replyToTicket(id, reply.trim());
  }
}
