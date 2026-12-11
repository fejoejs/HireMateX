import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';

export const GetUserId = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    const userId = request.user?.uid || request.user?.sub;
    if (!userId) {
      throw new UnauthorizedException(
        'User ID missing from authentication token',
      );
    }
    return userId;
  },
);
