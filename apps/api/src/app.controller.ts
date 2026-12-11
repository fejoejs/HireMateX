import { Controller, Get, UseGuards } from '@nestjs/common';
import { AppService } from './app.service';
import { SystemConfigService } from './config/config.service';
import { FirebaseAuthGuard } from './auth/authguard';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly configService: SystemConfigService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  getHealth() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('system/features')
  @UseGuards(FirebaseAuthGuard)
  async getFeatures() {
    const [ats, optimizer] = await Promise.all([
      this.configService.get('feature_ats_enabled'),
      this.configService.get('feature_optimizer_enabled'),
    ]);
    return {
      ats: ats !== 'false',
      optimizer: optimizer !== 'false',
    };
  }
}
