import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { FirebaseAuthGuard } from '../auth/authguard';
import { GetUserId } from '../auth/userid';
import { ApplicationService } from './application.service';
import {
  CreateApplicationDto,
  UpdateStatusDto,
  UpdateCoverLetterDto,
} from '../common/dtos/application';

@Controller('application')
@UseGuards(FirebaseAuthGuard)
export class ApplicationController {
  constructor(private readonly appService: ApplicationService) {}

  private assertObjectId(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid application ID format');
    }
  }

  @Post()
  @UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
  async createApplication(
    @GetUserId() userId: string,
    @Body() body: CreateApplicationDto,
  ) {
    return this.appService.createApplication(userId, body.jobId);
  }

  @Get()
  async getApplications(@GetUserId() userId: string) {
    return this.appService.getApplications(userId);
  }

  @Post(':id/tailor')
  async triggerTailoring(
    @GetUserId() userId: string,
    @Param('id') appId: string,
  ) {
    this.assertObjectId(appId);
    return this.appService.requestTailoring(userId, appId);
  }

  @Post(':id/submit-greenhouse')
  async submitToGreenhouse(
    @GetUserId() userId: string,
    @Param('id') appId: string,
  ) {
    this.assertObjectId(appId);
    return this.appService.submitToGreenhouse(userId, appId);
  }

  @Post(':id/self-report')
  async selfReportApplied(
    @GetUserId() userId: string,
    @Param('id') appId: string,
  ) {
    this.assertObjectId(appId);
    return this.appService.selfReportApplied(userId, appId);
  }

  @Post('self-report-job')
  @UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
  async selfReportJob(
    @GetUserId() userId: string,
    @Body() body: CreateApplicationDto,
  ) {
    return this.appService.createSelfReportedApplication(userId, body.jobId);
  }

  @Put(':id/status')
  @UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
  async updateStatus(
    @GetUserId() userId: string,
    @Param('id') appId: string,
    @Body() body: UpdateStatusDto,
  ) {
    this.assertObjectId(appId);
    return this.appService.updateStatus(userId, appId, body.status, body.notes);
  }

  @Put(':id/cover-letter')
  @UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
  async updateCoverLetter(
    @GetUserId() userId: string,
    @Param('id') appId: string,
    @Body() body: UpdateCoverLetterDto,
  ) {
    this.assertObjectId(appId);
    return this.appService.updateCoverLetter(userId, appId, body.coverLetter);
  }
}
