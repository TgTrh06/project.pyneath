import { Module } from '@nestjs/common';
import { UNIT_OF_WORK, type UnitOfWork } from '../../shared/kernel/unit-of-work';
import { API_CONFIG, type ApiConfig } from '../../platform/config/api-config';
import { DatabaseModule } from '../../platform/database/database.module';
import { PROJECTS_ACCESS, type ProjectsAccess } from '../projects/public-api';
import { ProjectsModule } from '../projects/projects.module';
import { RagModule } from '../rag/rag.module';
import { AGENT_GATEWAY_ACCESS } from './application/agent-gateway.ports';
import { AgentGatewayService } from './application/agent-gateway.service';
import { DrizzleAgentChangeSetRepository } from './infrastructure/agent-changeset.repository';
import { HttpAgentComputeClient } from './infrastructure/http-agent-compute.client';
import { AgentGatewayController } from './presentation/agent-gateway.controller';

@Module({
  imports: [DatabaseModule, ProjectsModule, RagModule],
  controllers: [AgentGatewayController],
  providers: [
    DrizzleAgentChangeSetRepository,
    {
      provide: HttpAgentComputeClient,
      inject: [API_CONFIG],
      useFactory: (config: ApiConfig) =>
        new HttpAgentComputeClient({
          baseUrl: config.API_AGENT_SERVICE_URL,
          secret: config.API_AGENT_SERVICE_SECRET,
          timeoutMs: config.API_AGENT_TIMEOUT_MS,
        }),
    },
    {
      provide: AGENT_GATEWAY_ACCESS,
      inject: [PROJECTS_ACCESS, HttpAgentComputeClient, DrizzleAgentChangeSetRepository, UNIT_OF_WORK],
      useFactory: (
        projects: ProjectsAccess,
        client: HttpAgentComputeClient,
        repo: DrizzleAgentChangeSetRepository,
        unitOfWork: UnitOfWork,
      ) => new AgentGatewayService(projects, client, repo, unitOfWork),
    },
  ],
  exports: [AGENT_GATEWAY_ACCESS],
})
export class AgentGatewayModule {}
