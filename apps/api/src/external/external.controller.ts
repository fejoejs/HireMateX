import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { ExternalBoardService } from './external.service';
import { FirebaseAuthGuard } from '../auth/authguard';
import { ExtensionAuthGuard } from '../auth/extguard';
import { GetUserId } from '../auth/userid';

@Controller()
export class ExternalBoardController {
  constructor(private readonly externalBoardService: ExternalBoardService) {}

  private assertObjectId(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid external board job ID format');
    }
  }

  @Get('user/extension-token')
  @UseGuards(FirebaseAuthGuard)
  async getExtensionToken(@GetUserId() userId: string) {
    const token = await this.externalBoardService.getExtensionToken(userId);
    return { token };
  }

  @Post('external-board/receive')
  @UseGuards(ExtensionAuthGuard)
  async receiveJob(@Body() dto: any, @GetUserId() userId: string) {
    const jobs = Array.isArray(dto)
      ? dto
      : dto && Array.isArray(dto.jobs)
        ? dto.jobs
        : null;
    if (jobs) {
      if (jobs.length > 200) {
        throw new BadRequestException('Batch size exceeds maximum of 200 jobs');
      }
      return this.externalBoardService.saveOrRefreshBatch(userId, jobs);
    }
    return this.externalBoardService.saveOrRefresh(userId, dto);
  }

  @Get('external-board/list')
  @UseGuards(FirebaseAuthGuard)
  async getList(@GetUserId() userId: string) {
    return this.externalBoardService.getFilteredJobs(userId);
  }

  @Post('external-board/:id/mark-pending')
  @UseGuards(FirebaseAuthGuard)
  async markPending(@Param('id') jobId: string, @GetUserId() userId: string) {
    this.assertObjectId(jobId);
    return this.externalBoardService.markPending(userId, jobId);
  }

  @Post('external-board/:id/confirm-applied')
  @UseGuards(FirebaseAuthGuard)
  async confirmApplied(
    @Param('id') jobId: string,
    @GetUserId() userId: string,
  ) {
    this.assertObjectId(jobId);
    return this.externalBoardService.confirmApplied(userId, jobId);
  }

  @Post('external-board/:id/confirm-not-applied')
  @UseGuards(FirebaseAuthGuard)
  async confirmNotApplied(
    @Param('id') jobId: string,
    @GetUserId() userId: string,
  ) {
    this.assertObjectId(jobId);
    return this.externalBoardService.clearPending(userId, jobId);
  }

  @Post('external-board/:id/dismiss')
  @UseGuards(FirebaseAuthGuard)
  async dismissJob(@Param('id') jobId: string, @GetUserId() userId: string) {
    this.assertObjectId(jobId);
    return this.externalBoardService.dismissJob(userId, jobId);
  }
}
