import { Body, Controller, Get, Put } from '@nestjs/common';
import { Roles } from '../auth/auth.decorators';
import { MailService } from './mail.service';

@Controller('mail')
export class MailController {
  constructor(private readonly mail: MailService) {}

  @Roles('admin')
  @Get('settings')
  settings() {
    return this.mail.getSettings();
  }

  @Roles('admin')
  @Put('settings')
  saveSettings(@Body() body: unknown) {
    return this.mail.saveSettings(body);
  }
}
