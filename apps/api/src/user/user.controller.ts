import { Controller, Get, Post, Body, UseGuards, Req } from '@nestjs/common';
import { FirebaseAuthGuard } from '../auth/authguard';
import { GetUserId } from '../auth/userid';
import { UserProfileService } from './user.service';

@Controller('user/profile')
@UseGuards(FirebaseAuthGuard)
export class UserProfileController {
  constructor(private readonly profileService: UserProfileService) {}

  @Get()
  async getProfile(@GetUserId() userId: string, @Req() req: any) {
    return this.profileService.getProfile(userId, req.user);
  }

  @Post()
  async updateProfile(
    @GetUserId() userId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.profileService.updateProfile(userId, body, req.user);
  }
}
