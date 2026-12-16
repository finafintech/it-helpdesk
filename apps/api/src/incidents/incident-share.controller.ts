import { Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { CurrentUser, Public, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../users/user.types';
import { IncidentsService } from './incidents.service';

@Controller()
export class IncidentShareController {
  constructor(private readonly incidents: IncidentsService) {}

  @Roles('pjowner', 'admin')
  @Post('incidents/:id/share-link')
  createShareLink(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.incidents.createShareLink(id, user);
  }

  @Public()
  @Get('public/incident/:token')
  getSharedIncident(@Param('token') token: string) {
    return this.incidents.getSharedIncident(token);
  }
}
