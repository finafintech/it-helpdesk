import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { DatabaseService } from '../database/database.module';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import { UsersService } from './users.service';
import { DEMO_EMAILS, type AuthUser } from './user.types';
import { config } from '../config';

@Controller('users')
export class UsersController {
  constructor(private readonly db: DatabaseService, private readonly users: UsersService) {}

  @Roles('admin')
  @Get()
  list() { return this.users.list(); }

  @Roles('admin')
  @Post()
  create(@Body() body: unknown) { return this.users.create(body); }

  @Roles('admin')
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser, @Body() body: unknown) {
    return this.users.update(id, actor, body);
  }

  @Roles('admin')
  @Get('owners')
  async owners() {
    if (config.isProduction) {
      return (await this.db.query(
        'SELECT id, name, role FROM users WHERE is_active = true AND lower(email) <> ALL($1::text[]) ORDER BY name',
        [DEMO_EMAILS],
      )).rows;
    }
    return (await this.db.query('SELECT id, name, role FROM users WHERE is_active = true ORDER BY name')).rows;
  }

  @Roles('pjowner', 'admin')
  @Get('assignable')
  async assignable() {
    const { rows } = config.isProduction
      ? await this.db.query(
        "SELECT id, email, name, role FROM users WHERE role IN ('pjowner', 'admin') AND is_active = true AND lower(email) <> ALL($1::text[]) ORDER BY name",
        [DEMO_EMAILS],
      )
      : await this.db.query(
        "SELECT id, email, name, role FROM users WHERE role IN ('pjowner', 'admin') AND is_active = true ORDER BY name",
      );
    return rows;
  }

  @Roles('pjowner', 'admin')
  @Get('requesters')
  async requesters() {
    const { rows } = config.isProduction
      ? await this.db.query(
        "SELECT id, email, name, role FROM users WHERE role = 'requester' AND is_active = true AND lower(email) <> ALL($1::text[]) ORDER BY name",
        [DEMO_EMAILS],
      )
      : await this.db.query(
        "SELECT id, email, name, role FROM users WHERE role = 'requester' AND is_active = true ORDER BY name",
      );
    return rows;
  }
}
