import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard, RolesGuard } from './auth/auth.guards';
import { ApiKeyGuard } from './auth/api-key.guard';
import { CategoriesModule } from './categories/categories.module';
import { DatabaseModule } from './database/database.module';
import { IncidentsModule } from './incidents/incidents.module';
import { IssuesModule } from './issues/issues.module';
import { JiraModule } from './jira/jira.module';
import { MailModule } from './mail/mail.module';
import { ProjectsModule } from './projects/projects.module';
import { ShareModule } from './share/share.module';
import { UsersController } from './users/users.controller';
import { UsersService } from './users/users.service';
import { AppController } from './app.controller';

@Module({
  imports: [DatabaseModule, AuthModule, CategoriesModule, IncidentsModule, IssuesModule, JiraModule, MailModule, ProjectsModule, ShareModule],
  controllers: [AppController, UsersController],
  providers: [
    UsersService,
    { provide: APP_GUARD, useClass: ApiKeyGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
