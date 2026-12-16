import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { IssuesService } from './issues.service';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../users/user.types';

@Controller('issues')
export class IssuesController {
  constructor(private readonly issues: IssuesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, string>) {
    return this.issues.list(user, query);
  }

  @Get('summary')
  summary(@CurrentUser() user: AuthUser, @Query() query: Record<string, string>) {
    return this.issues.summary(user, query);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.issues.create(user, body);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.issues.get(id, user);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
    @Body() body: unknown,
  ) {
    return this.issues.update(id, user, body);
  }

  @Roles('pjowner', 'admin')
  @Post(':id/comments')
  addComment(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
    @Body() body: unknown,
  ) {
    return this.issues.addComment(id, user, body);
  }
}
