import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { JiraService } from './jira.service';
import { Roles } from '../auth/auth.decorators';

@Controller('jira')
export class JiraController {
  constructor(private readonly jira: JiraService) {}

  @Get('availability')
  availability() {
    return this.jira.availability();
  }

  @Roles('admin')
  @Get('settings')
  list() {
    return this.jira.list();
  }

  @Roles('admin')
  @Get('settings/encryption-key')
  encryptionKeyStatus() {
    return this.jira.encryptionKeyStatus();
  }

  @Roles('admin')
  @Put('settings/encryption-key')
  saveEncryptionKey(@Body() body: unknown) {
    return this.jira.saveEncryptionKey(body);
  }

  @Roles('admin')
  @Put('settings/:project')
  upsert(@Param('project') project: string, @Body() body: unknown) {
    return this.jira.upsert(project, body);
  }
}
