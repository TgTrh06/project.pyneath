import { Inject, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { API_CONFIG, type ApiConfig } from '../../platform/config/api-config';
import { DatabaseModule } from '../../platform/database/database.module';
import { MailerService } from '../../platform/mail/mailer.service';
import { UNIT_OF_WORK, type UnitOfWork } from '../../shared/kernel/unit-of-work';
import {
  ACCOUNT_PROVISIONING,
  IDENTITY_ACCESS,
  type AccountProvisioning,
  type IdentityAccess,
} from '../identity/public-api';
import { IdentityModule } from '../identity/identity.module';
import { DemoService } from './application/demo.service';
import {
  DOCUMENT_STORAGE,
  EXPENSES_REPOSITORY,
  EXPENSE_AGENT,
  EXPENSE_MAILER,
  EXTRACTION_QUEUE,
  NOTIFICATION_EVENTS,
  type DocumentStoragePort,
  type ExpenseAgentPort,
  type ExpensesRepository,
  type ExtractionQueuePort,
  type MailerPort,
  type NotificationEventsPort,
} from './application/expenses.ports';
import { ExpensesService } from './application/expenses.service';
import { HybridDocumentStorage } from './infrastructure/document-storage';
import { EnterpriseBootstrapService } from './infrastructure/enterprise-bootstrap.service';
import { HttpExpenseAgentClient } from './infrastructure/expense-agent-client';
import { DrizzleExpensesRepository } from './infrastructure/expenses.repository';
import { ExtractionQueueService } from './infrastructure/extraction-queue.service';
import { InMemoryNotificationEvents } from './infrastructure/notification-events';
import { DemoController } from './presentation/demo.controller';
import { ExpensesController } from './presentation/expenses.controller';
import { NotificationsController } from './presentation/notifications.controller';
import { VendorsAuditController } from './presentation/vendors-audit.controller';

@Module({
  imports: [DatabaseModule, IdentityModule],
  controllers: [ExpensesController, VendorsAuditController, NotificationsController, DemoController],
  providers: [
    MailerService,
    DrizzleExpensesRepository,
    HybridDocumentStorage,
    HttpExpenseAgentClient,
    ExtractionQueueService,
    InMemoryNotificationEvents,
    EnterpriseBootstrapService,
    { provide: EXPENSES_REPOSITORY, useExisting: DrizzleExpensesRepository },
    { provide: DOCUMENT_STORAGE, useExisting: HybridDocumentStorage },
    { provide: EXPENSE_AGENT, useExisting: HttpExpenseAgentClient },
    { provide: EXTRACTION_QUEUE, useExisting: ExtractionQueueService },
    { provide: EXPENSE_MAILER, useExisting: MailerService },
    { provide: NOTIFICATION_EVENTS, useExisting: InMemoryNotificationEvents },
    {
      provide: ExpensesService,
      inject: [
        EXPENSES_REPOSITORY,
        DOCUMENT_STORAGE,
        EXPENSE_AGENT,
        EXTRACTION_QUEUE,
        EXPENSE_MAILER,
        NOTIFICATION_EVENTS,
      ],
      useFactory: (
        repo: ExpensesRepository,
        storage: DocumentStoragePort,
        agent: ExpenseAgentPort,
        queue: ExtractionQueuePort,
        mailer: MailerPort,
        events: NotificationEventsPort,
      ) => new ExpensesService(repo, storage, agent, queue, mailer, events),
    },
    {
      provide: DemoService,
      inject: [
        EXPENSE_AGENT,
        API_CONFIG,
        ACCOUNT_PROVISIONING,
        EXPENSES_REPOSITORY,
        UNIT_OF_WORK,
        DOCUMENT_STORAGE,
      ],
      useFactory: (
        agent: ExpenseAgentPort,
        config: ApiConfig,
        accounts: AccountProvisioning,
        repo: ExpensesRepository,
        uow: UnitOfWork,
        storage: DocumentStoragePort,
      ) =>
        new DemoService(
          agent,
          {
            demoMode: config.DEMO_MODE === 'true',
            adminEmail: config.BOOTSTRAP_ADMIN_EMAIL,
            adminPassword: config.BOOTSTRAP_ADMIN_PASSWORD,
          },
          { accounts, repo, uow, storage },
        ),
    },
  ],
  exports: [ExpensesService, DemoService, EXPENSES_REPOSITORY, NOTIFICATION_EVENTS, DOCUMENT_STORAGE],
})
export class ExpensesModule implements OnModuleInit, OnModuleDestroy {
  private resetSub?: { unsubscribe(): void };
  private auditSub?: { unsubscribe(): void };

  constructor(
    private readonly queue: ExtractionQueueService,
    private readonly expenses: ExpensesService,
    @Inject(IDENTITY_ACCESS) private readonly identity: IdentityAccess,
  ) {}

  onModuleInit(): void {
    this.queue.registerProcessor(payload => this.expenses.processExtractionJob(payload));
    this.resetSub = this.identity.passwordResetRequested.subscribe(event => {
      void this.expenses.notifyAdminsPasswordResetRequested(event);
    });
    this.auditSub = this.identity.auditEvents?.subscribe(event => {
      void this.expenses.recordExternalAudit(event);
    });
  }

  onModuleDestroy(): void {
    this.resetSub?.unsubscribe();
    this.auditSub?.unsubscribe();
  }
}
