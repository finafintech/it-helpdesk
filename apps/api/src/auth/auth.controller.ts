import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { CurrentUser, Public } from './auth.decorators';
import type { AuthUser } from '../users/user.types';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  login(@Body() body: unknown, @Req() request: Request) {
    return this.auth.login(body, request.ip ?? 'unknown');
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }
}
