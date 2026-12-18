import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { PostgresUnitOfWork } from '../../platform/database/postgres-unit-of-work';
import { IdentityModule } from '../identity/identity.module';
import { ACCOUNT_PROVISIONING, type AccountProvisioning } from '../identity/public-api';
import {
  SOCRATIC_AGENT_CLIENT,
  SOCRATIC_PRIVACY_ACCESS,
  SOCRATIC_REALTIME_EVENTS,
  SOCRATIC_REPOSITORY,
  type SocraticAgentClient,
  type SocraticRealtimeEvents,
  type SocraticRepository,
} from './application/socratic.ports';
import { SocraticService } from './application/socratic.service';
import { HttpSocraticAgentClient } from './infrastructure/socratic-agent.client';
import { DrizzleSocraticRepository } from './infrastructure/socratic.repository';
import { SocraticSeeder } from './infrastructure/socratic.seed';
import { SocraticController } from './presentation/socratic.controller';
import { SocraticGateway } from './presentation/socratic.gateway';

@Module({
  imports: [DatabaseModule, IdentityModule],
  controllers: [SocraticController],
  providers: [
    DrizzleSocraticRepository,
    { provide: SOCRATIC_REPOSITORY, useExisting: DrizzleSocraticRepository },
    HttpSocraticAgentClient,
    { provide: SOCRATIC_AGENT_CLIENT, useExisting: HttpSocraticAgentClient },
    SocraticGateway,
    { provide: SOCRATIC_REALTIME_EVENTS, useExisting: SocraticGateway },
    SocraticSeeder,
    {
      provide: SocraticService,
      inject: [
        SOCRATIC_REPOSITORY,
        SOCRATIC_AGENT_CLIENT,
        SOCRATIC_REALTIME_EVENTS,
        ACCOUNT_PROVISIONING,
        PostgresUnitOfWork,
      ],
      useFactory: (
        repository: SocraticRepository,
        agentClient: SocraticAgentClient,
        realtime: SocraticRealtimeEvents,
        accounts: AccountProvisioning,
        transactions: PostgresUnitOfWork,
      ) =>
        new SocraticService(repository, agentClient, realtime, accounts, transactions, {
          now: () => new Date(),
        }),
    },
    { provide: SOCRATIC_PRIVACY_ACCESS, useExisting: SocraticService },
  ],
  exports: [SOCRATIC_PRIVACY_ACCESS],
})
export class SocraticModule {}
