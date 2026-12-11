import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { FirebaseAuthGuard } from '../auth/authguard';
import { AdminGuard } from '../auth/adminguard';
import { AdminDbService } from './db.service';

@Controller('admin/db')
@UseGuards(FirebaseAuthGuard, AdminGuard)
export class AdminDbController {
  constructor(private readonly adminDbService: AdminDbService) {}

  @Get('stats')
  async getStats() {
    return this.adminDbService.getCollectionCounts();
  }

  @Get('analytics')
  async getAnalytics() {
    return this.adminDbService.getAnalytics();
  }

  @Get('storage-stats')
  async getStorageStats() {
    return this.adminDbService.getStorageStats();
  }

  @Post('cleanup/expired-external-jobs')
  async cleanupExpiredExternalJobs() {
    return this.adminDbService.forceExpireExternalBoardJobs();
  }

  @Post('cleanup/stale-confirmations')
  async cleanupStaleConfirmations(@Body('olderThanHours') hours: number = 24) {
    const parsed = Number(hours);
    const safeHours = Number.isFinite(parsed) && parsed >= 0 ? parsed : 24;
    return this.adminDbService.clearStalePendingConfirmations(safeHours);
  }

  @Post('cleanup/sent-digests')
  async cleanupSentDigests() {
    return this.adminDbService.clearSentDigests();
  }

  @Post('cleanup/closed-jobs')
  async cleanupClosedJobs(@Body('olderThanDays') days: number = 30) {
    const parsed = Number(days);
    const safeDays = Number.isFinite(parsed) && parsed >= 0 ? parsed : 30;
    return this.adminDbService.clearClosedJobs(safeDays);
  }

  @Post('cleanup/company/:companySlug')
  async purgeCompanyJobs(@Param('companySlug') slug: string) {
    return this.adminDbService.purgeCompanyJobs(slug);
  }

  @Post('cleanup/external-platform/:platform')
  async purgeExternalPlatformJobs(
    @Param('platform') platform: 'LinkedIn' | 'Indeed' | 'Naukri',
  ) {
    if (!['LinkedIn', 'Indeed', 'Naukri'].includes(platform)) {
      throw new BadRequestException('Invalid external platform');
    }
    return this.adminDbService.purgeBySourcePlatform(platform);
  }

  @Post('cleanup/all-jobs')
  async purgeAllJobs(@Query('source') source: string) {
    return this.adminDbService.purgeAllJobs(source);
  }

  @Get('jobs')
  async browseJobs(
    @Query('search') search: string,
    @Query('source') source: 'tier1-3' | 'external-board',
    @Query('page') page = '1',
  ) {
    const safePage = Math.max(1, parseInt(String(page), 10) || 1);
    return this.adminDbService.browseJobs(search, source, safePage);
  }

  @Delete('job/:id')
  async deleteOneJob(
    @Param('id') id: string,
    @Query('source') source: 'tier1-3' | 'external-board',
  ) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid job ID format');
    }
    return this.adminDbService.deleteOneJob(id, source);
  }

  @Get('scraper-stats')
  async getScraperStats() {
    return this.adminDbService.getScraperStats();
  }

  @Post('snapshot')
  async createSnapshot() {
    return this.adminDbService.createSnapshot();
  }

  @Post('snapshot/rollback')
  async rollbackSnapshot() {
    return this.adminDbService.rollbackSnapshot();
  }

  @Post('scraper-trigger')
  async triggerScraper() {
    return this.adminDbService.triggerScraper();
  }

  @Post('digest-trigger')
  async triggerDigest() {
    return this.adminDbService.triggerDigest();
  }
}
