import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { config } from '../config';
import { AttachmentsService } from './attachments.service';
import { CurrentUser } from '../auth/auth.decorators';
import type { AuthUser } from '../users/user.types';

@Controller('issues/:issueId/attachments')
export class AttachmentsController {
  constructor(private readonly attachments: AttachmentsService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: config.maxUploadBytes } }))
  upload(
    @Param('issueId', ParseIntPipe) issueId: number,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attachments.upload(issueId, user, file);
  }

  @Get(':attachmentId/download')
  async download(
    @Param('issueId', ParseIntPipe) issueId: number,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
    @CurrentUser() user: AuthUser,
    @Res() response: Response,
  ) {
    const file = await this.attachments.getDownload(issueId, attachmentId, user);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.download(file.path, file.filename);
  }
}
