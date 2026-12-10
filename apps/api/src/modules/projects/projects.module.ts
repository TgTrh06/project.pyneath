import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { PROJECTS_ACCESS } from './application/projects.ports';
import { ProjectsService } from './application/projects.service';
import { DrizzleProjectsRepository } from './infrastructure/projects.repository';
import { ProjectsController } from './presentation/projects.controller';

@Module({
  imports: [DatabaseModule],
  controllers: [ProjectsController],
  providers: [
    DrizzleProjectsRepository,
    {
      provide: PROJECTS_ACCESS,
      inject: [DrizzleProjectsRepository],
      useFactory: (repo: DrizzleProjectsRepository) => new ProjectsService(repo),
    },
  ],
  exports: [PROJECTS_ACCESS],
})
export class ProjectsModule {}
