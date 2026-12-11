import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { FirebaseAuthGuard } from '../auth/authguard';
import { AdminGuard } from '../auth/adminguard';
import { SystemConfigService } from './config.service';

@Controller('public/config')
export class PublicConfigController {
  constructor(private readonly configService: SystemConfigService) {}

  @Get('features')
  async getFeatures() {
    const ats = await this.configService.get('feature_ats_enabled');
    const optimizer = await this.configService.get('feature_optimizer_enabled');
    return {
      feature_ats_enabled: ats !== 'false',
      feature_optimizer_enabled: optimizer !== 'false',
    };
  }
}

@Controller('admin')
@UseGuards(FirebaseAuthGuard, AdminGuard)
export class SystemConfigController {
  constructor(private readonly configService: SystemConfigService) {}

  // Configuration settings management
  @Get('config')
  async getConfigs() {
    return this.configService.getAllConfigs();
  }

  @Post('config')
  async updateConfig(
    @Body() body: { key?: string; value?: string; description?: string },
  ) {
    if (typeof body?.key !== 'string' || !body.key.trim()) {
      throw new BadRequestException('Config key is required');
    }
    if (typeof body?.value !== 'string') {
      throw new BadRequestException('Config value must be a string');
    }
    return this.configService.set(
      body.key.trim(),
      body.value,
      body.description,
    );
  }

  @Get('config/test-gemini')
  async testGeminiKey() {
    return this.configService.testGeminiKey();
  }

  @Get('config/test-telegram')
  async testTelegramBot() {
    return this.configService.testTelegramBot();
  }

  // User directory management
  @Get('users')
  async getUsers() {
    return this.configService.getAllUsers();
  }

  @Put('users/:id/role')
  async updateRole(
    @Param('id') id: string,
    @Body('role') role: 'user' | 'admin',
  ) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid user ID format');
    }
    if (role !== 'user' && role !== 'admin') {
      throw new BadRequestException('Role must be "user" or "admin"');
    }
    return this.configService.updateUserRole(id, role);
  }

  @Delete('users/:id')
  async deleteUser(@Param('id') id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid user ID format');
    }
    return this.configService.deleteUser(id);
  }

  @Post('users/:id/impersonate')
  async generateImpersonationToken(@Param('id') clerkId: string) {
    return this.configService.generateImpersonationToken(clerkId);
  }
}
