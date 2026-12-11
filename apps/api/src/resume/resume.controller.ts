import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Res,
  Body,
  Delete,
  Query,
} from '@nestjs/common';
import type { Response } from 'express';
import { Types } from 'mongoose';
import { FileInterceptor } from '@nestjs/platform-express';
import { FirebaseAuthGuard } from '../auth/authguard';
import { GetUserId } from '../auth/userid';
import { ResumeService } from './resume.service';

@Controller('resume')
@UseGuards(FirebaseAuthGuard)
export class ResumeController {
  constructor(private readonly resumeService: ResumeService) {}

  private assertResumeObjectId(resumeId: string) {
    if (!resumeId || !Types.ObjectId.isValid(resumeId)) {
      throw new BadRequestException('Invalid resume ID');
    }
  }

  private validateResumeFile(file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    const allowedMimeTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    const ext = file.originalname?.split('.').pop()?.toLowerCase();
    if (
      !allowedMimeTypes.includes(file.mimetype) &&
      ext !== 'pdf' &&
      ext !== 'docx'
    ) {
      throw new BadRequestException(
        'Invalid file type. Only PDF and DOCX documents are supported.',
      );
    }
    if (ext === 'doc' || file.mimetype === 'application/msword') {
      throw new BadRequestException(
        'Legacy .doc files are not supported. Please convert to .docx or PDF.',
      );
    }
    if (file.size > 4 * 1024 * 1024) {
      throw new BadRequestException('File size exceeds the 4MB limit.');
    }
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadResume(
    @GetUserId() userId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    this.validateResumeFile(file);

    const resume = await this.resumeService.uploadAndParse(
      userId,
      file.originalname,
      file.buffer,
      file.mimetype,
      false, // isAtsCheckOnly = false
    );

    return {
      message: 'Resume uploaded successfully. Parsing started.',
      resumeId: resume.id,
      originalFileName: resume.originalFileName,
    };
  }

  @Post('upload-ats')
  @UseInterceptors(FileInterceptor('file'))
  async uploadResumeAts(
    @GetUserId() userId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    this.validateResumeFile(file);

    const resume = await this.resumeService.uploadAndParse(
      userId,
      file.originalname,
      file.buffer,
      file.mimetype,
      true, // isAtsCheckOnly = true
    );

    return {
      message: 'Resume uploaded for ATS checking. Parsing started.',
      resumeId: resume.id,
      originalFileName: resume.originalFileName,
    };
  }

  @Get('latest')
  async getLatestResume(
    @GetUserId() userId: string,
    @Query('scanner') scanner?: string,
  ) {
    const isAts = scanner === 'true';
    return this.resumeService.getLatestResume(userId, isAts);
  }

  @Get(':id/download')
  async getDownloadUrl(
    @GetUserId() userId: string,
    @Param('id') resumeId: string,
  ) {
    const downloadUrl = await this.resumeService.getDownloadUrl(
      userId,
      resumeId,
    );
    return { downloadUrl };
  }

  @Get(':id')
  async getResumeById(
    @GetUserId() userId: string,
    @Param('id') resumeId: string,
  ) {
    this.assertResumeObjectId(resumeId);
    return this.resumeService.getResumeById(userId, resumeId);
  }

  @Get(':id/download-file')
  async downloadResumeFile(
    @GetUserId() userId: string,
    @Param('id') resumeId: string,
    @Res() res: Response,
  ) {
    this.assertResumeObjectId(resumeId);
    const { buffer, originalFileName, mimeType } =
      await this.resumeService.getResumeFileFromDb(userId, resumeId);
    const safeFileName = (originalFileName || 'resume.pdf').replace(
      /["\r\n]/g,
      '_',
    );
    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeFileName}"; filename*=UTF-8''${encodeURIComponent(safeFileName)}`,
    );
    res.send(buffer);
  }

  @Post(':id/ats-analyze')
  async analyzeAts(
    @GetUserId() userId: string,
    @Param('id') resumeId: string,
    @Body('targetJobTitle') targetJobTitle?: string,
  ) {
    this.assertResumeObjectId(resumeId);
    return this.resumeService.analyzeAts(userId, resumeId, targetJobTitle);
  }

  @Delete(':id')
  async deleteResume(
    @GetUserId() userId: string,
    @Param('id') resumeId: string,
  ) {
    this.assertResumeObjectId(resumeId);
    return this.resumeService.deleteResume(userId, resumeId);
  }

  @Post(':id/optimize')
  async optimizeResume(
    @GetUserId() userId: string,
    @Param('id') resumeId: string,
    @Body('jobId') jobId?: string,
    @Body('customJobTitle') customJobTitle?: string,
    @Body('customJobDescription') customJobDescription?: string,
  ) {
    this.assertResumeObjectId(resumeId);
    return this.resumeService.optimizeResume(
      userId,
      resumeId,
      jobId,
      customJobTitle,
      customJobDescription,
    );
  }
}
