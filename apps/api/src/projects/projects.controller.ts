import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../users/user.types';

@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query('includeInactive') includeInactive?: string) {
    return this.projects.list(includeInactive === 'true' && user.role === 'admin');
  }

  @Roles('admin')
  @Post()
  createProject(@Body() body: unknown) {
    return this.projects.createProject(body);
  }

  @Roles('admin')
  @Patch('environments/:id')
  updateEnvironment(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.projects.updateEnvironment(id, body);
  }

  @Roles('admin')
  @Patch(':key')
  updateProject(@Param('key') key: string, @Body() body: unknown) {
    return this.projects.updateProject(key, body);
  }

  @Roles('admin')
  @Post(':project/environments')
  createEnvironment(@Param('project') project: string, @Body() body: unknown) {
    return this.projects.createEnvironment(project, body);
  }
}
