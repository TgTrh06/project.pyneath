import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { AGENT_GATEWAY_ACCESS, type AgentGatewayAccess } from '../agent-gateway/public-api';
import { AgentGatewayModule } from '../agent-gateway/agent-gateway.module';
import { HABITS_ACCESS, type HabitsAccess } from '../habits/public-api';
import { HabitsModule } from '../habits/habits.module';
import { PROJECTS_ACCESS, type ProjectsAccess } from '../projects/public-api';
import { ProjectsModule } from '../projects/projects.module';
import { RAG_ACCESS, type RagAccess } from '../rag/public-api';
import { RagModule } from '../rag/rag.module';
import { PILOT_ACCESS } from './application/pilot.ports';
import { PilotService } from './application/pilot.service';
import { DrizzlePilotRepository } from './infrastructure/pilot.repository';
import { PilotController } from './presentation/pilot.controller';

@Module({
  imports: [DatabaseModule, ProjectsModule, HabitsModule, RagModule, AgentGatewayModule],
  controllers: [PilotController],
  providers: [
    DrizzlePilotRepository,
    {
      provide: PILOT_ACCESS,
      inject: [DrizzlePilotRepository, PROJECTS_ACCESS, HABITS_ACCESS, RAG_ACCESS, AGENT_GATEWAY_ACCESS],
      useFactory: (
        repo: DrizzlePilotRepository,
        projects: ProjectsAccess,
        habits: HabitsAccess,
        rag: RagAccess,
        agentGateway: AgentGatewayAccess,
      ) => new PilotService(repo, projects, habits, rag, agentGateway),
    },
  ],
  exports: [PILOT_ACCESS],
})
export class PilotModule {}
