import { Module } from '@nestjs/common';
import { IssuesModule } from '../issues/issues.module';
import { ShareController } from './share.controller';
import { ShareService } from './share.service';

@Module({
  imports: [IssuesModule],
  controllers: [ShareController],
  providers: [ShareService],
})
export class ShareModule {}
