import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, StreamableFile } from '@nestjs/common';
import { IncidentsService } from './incidents.service';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../users/user.types';

@Controller('incidents')
export class IncidentsController {
  constructor(private readonly incidents: IncidentsService) {}

  @Get()
  list(@Query() query: Record<string, string>) {
    return this.incidents.list(query);
  }

  @Get(':id/document')
  async document(@Param('id', ParseIntPipe) id: number) {
    const { buffer, filename } = await this.incidents.document(id);
    return new StreamableFile(buffer, {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      disposition: `attachment; filename="${filename}"`,
    });
  }

  @Roles('pjowner', 'admin')
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.incidents.create(user, body);
  }

  @Roles('pjowner', 'admin')
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.incidents.update(id, body);
  }
}
