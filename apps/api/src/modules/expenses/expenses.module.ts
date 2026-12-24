import { Module, OnModuleInit } from '@nestjs/common';
import { API_CONFIG, type ApiConfig } from '../../platform/config/api-config';
import { DatabaseModule } from '../../platform/database/database.module';
import { PostgresUnitOfWork } from '../../platform/database/postgres-unit-of-work';
import { MailerService } from '../../platform/mail/mailer.service';
import { IdentityModule } from '../identity/identity.module';
import { ORGANIZATION_SETUP_ACCESS, type OrganizationSetupAccess } from '../identity/public-api';
import { ReconciliationModule } from '../reconciliation/reconciliation.module';
import {
  DOCUMENT_STORAGE,
  RECONCILIATION_REPOSITORY,
  type DocumentStoragePort,
  type ReconciliationRepository,
} from '../reconciliation/public-api';
import {
  EXPENSES_REPOSITORY,
  EXPENSE_AGENT,
  EXPENSE_AUDIT_HOOK,
  EXPENSE_MAILER,
  EXPENSE_PRESIGN,
  EXTRACTION_QUEUE,
  FEATURE_FLAGS_PORT,
  NOTIFICATION_EVENTS,
  type AuditHookPort,
  type ExpenseAgentPort,
  type ExpensePresignPort,
  type ExpensesRepository,
  type ExtractionQueuePort,
  type FeatureFlagsPort,
  type MailerPort,
  type NotificationEventsPort,
} from './application/expenses.ports';
import { ExpensesService } from './application/expenses.service';
import { HttpExpenseAgentClient } from './infrastructure/expense-agent-client';
import { DrizzleExpensesRepository } from './infrastructure/expenses.repository';
import { ExtractionQueueService } from './infrastructure/extraction-queue.service';
import { InMemoryNotificationEvents } from './infrastructure/notification-events';
import { S3PresignAdapter } from './infrastructure/s3-presign';
import { ExpensesController } from './presentation/expenses.controller';
import { FeaturesController } from './presentation/features.controller';
import { NotificationsController } from './presentation/notifications.controller';

@Module({
  imports: [DatabaseModule, IdentityModule, ReconciliationModule],
  controllers: [ExpensesController, NotificationsController, FeaturesController],
  providers: [
    MailerService,
    DrizzleExpensesRepository,
    S3PresignAdapter,
    HttpExpenseAgentClient,
    ExtractionQueueService,
    InMemoryNotificationEvents,
    { provide: EXPENSES_REPOSITORY, useExisting: DrizzleExpensesRepository },
    { provide: EXPENSE_PRESIGN, useExisting: S3PresignAdapter },
    { provide: EXPENSE_AGENT, useExisting: HttpExpenseAgentClient },
    { provide: EXTRACTION_QUEUE, useExisting: ExtractionQueueService },
    { provide: EXPENSE_MAILER, useExisting: MailerService },
    { provide: NOTIFICATION_EVENTS, useExisting: InMemoryNotificationEvents },
    {
      provide: FEATURE_FLAGS_PORT,
      inject: [API_CONFIG, ORGANIZATION_SETUP_ACCESS],
      useFactory: (config: ApiConfig, orgAccess: OrganizationSetupAccess): FeatureFlagsPort => ({
        getEnvMode: () => config.VERUNE_FEATURES,
        readOverrides: async organizationId =>
          orgAccess.readFeatureFlags ? orgAccess.readFeatureFlags(organizationId) : {},
        updateOverrides: async (organizationId, overrides) =>
          orgAccess.updateFeatureFlags ? orgAccess.updateFeatureFlags(organizationId, overrides) : overrides,
      }),
    },
    {
      provide: EXPENSE_AUDIT_HOOK,
      inject: [RECONCILIATION_REPOSITORY, PostgresUnitOfWork],
      useFactory: (reconRepo: ReconciliationRepository, uow: PostgresUnitOfWork): AuditHookPort => ({
        appendExpenseAudit: async input => {
          await uow.run(async ctx => {
            await reconRepo.appendAuditEvent(
              {
                organizationId: input.organizationId,
                bundleId: null,
                actorId: input.actorId,
                actorRole: input.actorRole,
                action: input.action,
                targetType: 'expense',
                targetId: input.expenseId,
                payload: input.payload,
              },
              ctx,
            );
          });
        },
      }),
    },
    {
      provide: ExpensesService,
      inject: [
        EXPENSES_REPOSITORY,
        DOCUMENT_STORAGE,
        EXPENSE_PRESIGN,
        EXPENSE_AGENT,
        EXTRACTION_QUEUE,
        EXPENSE_MAILER,
        NOTIFICATION_EVENTS,
        FEATURE_FLAGS_PORT,
        EXPENSE_AUDIT_HOOK,
      ],
      useFactory: (
        repo: ExpensesRepository,
        storage: DocumentStoragePort,
        presign: ExpensePresignPort,
        agent: ExpenseAgentPort,
        queue: ExtractionQueuePort,
        mailer: MailerPort,
        events: NotificationEventsPort,
        featureFlags: FeatureFlagsPort,
        auditHook: AuditHookPort,
      ) => new ExpensesService(repo, storage, presign, agent, queue, mailer, events, featureFlags, auditHook),
    },
  ],
  exports: [ExpensesService, EXPENSES_REPOSITORY, NOTIFICATION_EVENTS],
})
export class ExpensesModule implements OnModuleInit {
  constructor(
    private readonly queue: ExtractionQueueService,
    private readonly expenses: ExpensesService,
  ) {}

  onModuleInit(): void {
    this.queue.registerProcessor(payload => this.expenses.processExtractionJob(payload));
  }
}
