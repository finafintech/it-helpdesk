import { Module } from '@nestjs/common';
import { IssuesController } from './issues.controller';
import { IssuesService } from './issues.service';
import { AttachmentsController } from '../attachments/attachments.controller';
import { AttachmentsService } from '../attachments/attachments.service';
import { JiraModule } from '../jira/jira.module';

@Module({
  imports: [JiraModule],
  controllers: [IssuesController, AttachmentsController],
  providers: [IssuesService, AttachmentsService],
  exports: [AttachmentsService],
})
export class IssuesModule {}
