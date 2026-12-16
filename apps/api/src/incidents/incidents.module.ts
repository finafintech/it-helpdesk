import { Module } from '@nestjs/common';
import { IncidentsController } from './incidents.controller';
import { IncidentShareController } from './incident-share.controller';
import { IncidentsService } from './incidents.service';

@Module({
  controllers: [IncidentsController, IncidentShareController],
  providers: [IncidentsService],
})
export class IncidentsModule {}
