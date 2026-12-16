import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../users/user.types';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('includeInactive') includeInactive?: string,
    @Query('project') project?: string,
  ) {
    return this.categories.list(user, includeInactive === 'true', project);
  }

  @Roles('admin')
  @Post()
  create(@Body() body: unknown) {
    return this.categories.create(body);
  }

  @Roles('admin')
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.categories.update(id, body);
  }
}
