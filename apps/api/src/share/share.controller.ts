import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { config } from '../config';
import { ShareService } from './share.service';
import { CurrentUser, Public, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../users/user.types';

@Controller()
export class ShareController {
  constructor(private readonly share: ShareService) {}

  @Roles('pjowner', 'admin')
  @Post('issues/intake')
  createIntake(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.share.createIntake(user, body);
  }

  @Roles('pjowner', 'admin')
  @Post('issues/:id/share-link')
  createShareLink(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
    @Query('new') fresh?: string,
  ) {
    return this.share.createShareLink(id, user, fresh === 'true');
  }

  @Roles('pjowner', 'admin')
  @Patch('issues/:id/vendor-access')
  enableVendorAccess(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.share.enableVendorAccess(id, user);
  }

  @Public()
  @Get('public/ticket/:token')
  getTicket(@Param('token') token: string) {
    return this.share.getTicket(token);
  }

  @Public()
  @Post('public/ticket/:token/intake')
  submitIntake(@Param('token') token: string, @Body() body: unknown) {
    return this.share.submitIntake(token, body);
  }

  @Public()
  @Post('public/ticket/:token/attachments')
  @UseInterceptors(FilesInterceptor('files', 10, { limits: { fileSize: config.maxUploadBytes } }))
  uploadIntakeAttachments(@Param('token') token: string, @UploadedFiles() files: Express.Multer.File[]) {
    return this.share.addIntakeAttachments(token, files);
  }

  @Public()
  @Post('public/ticket/:token/notes')
  addVendorNote(@Param('token') token: string, @Body() body: unknown) {
    return this.share.addVendorNote(token, body);
  }

  @Public()
  @Patch('public/ticket/:token/status')
  updateVendorStatus(@Param('token') token: string, @Body() body: unknown) {
    return this.share.updateVendorStatus(token, body);
  }

  @Public()
  @Get('public/ticket/:token/attachments/:attachmentId/download')
  async downloadAttachment(
    @Param('token') token: string,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
    @Res() response: Response,
  ) {
    const file = await this.share.getTicketAttachment(token, attachmentId);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.download(file.path, file.filename);
  }
}
