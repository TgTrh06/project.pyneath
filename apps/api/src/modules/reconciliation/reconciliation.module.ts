import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { PostgresUnitOfWork } from '../../platform/database/postgres-unit-of-work';
import { ACCOUNT_PROVISIONING, type AccountProvisioning } from '../identity/public-api';
import { IdentityModule } from '../identity/identity.module';
import {
  AGENT_CLIENT,
  DOCUMENT_STORAGE,
  RECONCILIATION_EVENTS,
  RECONCILIATION_REPOSITORY,
  ZIP_EXTRACTOR,
  type AgentClientPort,
  type DocumentStoragePort,
  type ReconciliationEventsPort,
  type ReconciliationRepository,
  type ZipExtractorPort,
} from './application/reconciliation.ports';
import { ReconciliationService } from './application/reconciliation.service';
import { ShowcaseService } from './application/showcase.service';
import { HttpReconciliationAgentClient } from './infrastructure/agent-client';
import { HybridDocumentStorage } from './infrastructure/document-storage';
import { InMemoryReconciliationEvents } from './infrastructure/reconciliation-events';
import { DrizzleReconciliationRepository } from './infrastructure/reconciliation.repository';
import { SafeAdmZipExtractor } from './infrastructure/zip-extractor';
import { ReconciliationController } from './presentation/reconciliation.controller';
import { ShowcaseController } from './presentation/showcase.controller';

@Module({
  imports: [DatabaseModule, IdentityModule],
  controllers: [ReconciliationController, ShowcaseController],
  providers: [
    DrizzleReconciliationRepository,
    HybridDocumentStorage,
    SafeAdmZipExtractor,
    HttpReconciliationAgentClient,
    InMemoryReconciliationEvents,
    { provide: RECONCILIATION_REPOSITORY, useExisting: DrizzleReconciliationRepository },
    { provide: DOCUMENT_STORAGE, useExisting: HybridDocumentStorage },
    { provide: ZIP_EXTRACTOR, useExisting: SafeAdmZipExtractor },
    { provide: AGENT_CLIENT, useExisting: HttpReconciliationAgentClient },
    { provide: RECONCILIATION_EVENTS, useExisting: InMemoryReconciliationEvents },
    {
      provide: ReconciliationService,
      inject: [
        RECONCILIATION_REPOSITORY,
        DOCUMENT_STORAGE,
        ZIP_EXTRACTOR,
        AGENT_CLIENT,
        RECONCILIATION_EVENTS,
        PostgresUnitOfWork,
      ],
      useFactory: (
        repository: ReconciliationRepository,
        storage: DocumentStoragePort,
        zipExtractor: ZipExtractorPort,
        agentClient: AgentClientPort,
        events: ReconciliationEventsPort,
        transactions: PostgresUnitOfWork,
      ) =>
        new ReconciliationService(repository, storage, zipExtractor, agentClient, events, transactions, {
          now: () => new Date(),
        }),
    },
    {
      provide: ShowcaseService,
      inject: [
        RECONCILIATION_REPOSITORY,
        ACCOUNT_PROVISIONING,
        AGENT_CLIENT,
        PostgresUnitOfWork,
      ],
      useFactory: (
        repository: ReconciliationRepository,
        accountProvisioning: AccountProvisioning,
        agentClient: AgentClientPort,
        transactions: PostgresUnitOfWork,
      ) =>
        new ShowcaseService(repository, accountProvisioning, agentClient, transactions, {
          now: () => new Date(),
        }),
    },
  ],
  exports: [RECONCILIATION_REPOSITORY, DOCUMENT_STORAGE],
})
export class ReconciliationModule {}
