import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { FirebaseAuthGuard } from '../auth/authguard';
import { GetUserId } from '../auth/userid';
import { JobService } from './job.service';
import { UpdateFiltersDto } from '../common/dtos/job';
import { WorkerOrAdminGuard } from '../auth/workerguard';

@Controller('job')
export class JobController {
  constructor(private readonly jobService: JobService) {}

  @Post('filters')
  @UseGuards(FirebaseAuthGuard)
  @UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
  async updateFilters(
    @GetUserId() userId: string,
    @Body() body: UpdateFiltersDto,
  ) {
    return this.jobService.updateFilters(userId, body.email, body.filters);
  }

  @Get('dashboard')
  @UseGuards(FirebaseAuthGuard)
  async getDashboard(@GetUserId() userId: string) {
    return this.jobService.getDashboardJobs(userId);
  }

  @Get('integrations')
  @UseGuards(FirebaseAuthGuard)
  async getJobIntegrations() {
    return this.jobService.getIntegrationStatuses();
  }

  @Post(':id/match')
  @UseGuards(FirebaseAuthGuard)
  async triggerMatch(@GetUserId() userId: string, @Param('id') jobId: string) {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new BadRequestException('Invalid job ID format');
    }
    return this.jobService.requestJobMatch(userId, jobId);
  }

  @Post(':id/dismiss')
  @UseGuards(FirebaseAuthGuard)
  async dismissJob(@GetUserId() userId: string, @Param('id') jobId: string) {
    if (!Types.ObjectId.isValid(jobId)) {
      throw new BadRequestException('Invalid job ID format');
    }
    return this.jobService.dismissJob(userId, jobId);
  }

  @Post('system/trigger-global-crawl')
  @UseGuards(WorkerOrAdminGuard)
  async triggerGlobalCrawl() {
    if (process.env.VERCEL) {
      await this.jobService.crawlGlobalJobs();
      return { status: 'Crawl completed successfully' };
    }
    this.jobService
      .crawlGlobalJobs()
      .catch((e) => console.error('[JobController] Crawl failed:', e));
    return { status: 'Crawl triggered successfully' };
  }

  @Post('system/validate-ats-config')
  @UseGuards(WorkerOrAdminGuard)
  async validateAtsConfig() {
    await this.jobService.validateCompanyConfig();
    return { status: 'ATS validation completed successfully' };
  }
}
