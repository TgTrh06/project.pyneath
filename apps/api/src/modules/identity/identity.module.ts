import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Subject } from 'rxjs';
import { DatabaseModule } from '../../platform/database/database.module';
import { MailerService } from '../../platform/mail/mailer.service';
import type { IdentityAuditEvent, PasswordResetRequestedEvent } from './domain/identity';
import { DrizzleIdentityRepository } from './infrastructure/identity.repository';
import { identityCrypto } from './infrastructure/identity-crypto';
import { IdentityService } from './application/identity.service';
import {
  IDENTITY_ACCESS,
  IDENTITY_MAILER,
  IDENTITY_REPOSITORY,
  type IdentityMailer,
  type IdentityRepository,
} from './application/identity.ports';
import { IdentityController } from './presentation/identity.controller';
import { IdentityGuard } from './presentation/identity.guard';
import { IdentityHttpAdapter } from './presentation/identity-http.adapter';
import { ACCOUNT_ACCESS, ACCOUNT_PROVISIONING, ACCOUNT_REMOVAL } from './application/account.ports';
import { DrizzleAccountRepository } from './infrastructure/account.repository';

@Module({
  imports: [DatabaseModule],
  controllers: [IdentityController],
  providers: [
    MailerService,
    DrizzleIdentityRepository,
    DrizzleAccountRepository,
    { provide: ACCOUNT_ACCESS, useExisting: DrizzleAccountRepository },
    { provide: ACCOUNT_REMOVAL, useExisting: DrizzleAccountRepository },
    { provide: ACCOUNT_PROVISIONING, useExisting: DrizzleAccountRepository },
    { provide: IDENTITY_REPOSITORY, useExisting: DrizzleIdentityRepository },
    { provide: IDENTITY_MAILER, useExisting: MailerService },
    {
      provide: IdentityService,
      inject: [IDENTITY_REPOSITORY, IDENTITY_MAILER],
      useFactory: (repository: IdentityRepository, mailer: IdentityMailer) =>
        new IdentityService(
          repository,
          identityCrypto,
          { now: () => new Date() },
          {
            revokedSessions: new Subject<string>(),
            deletedAccounts: new Subject<string>(),
            passwordResetRequested: new Subject<PasswordResetRequestedEvent>(),
            auditEvents: new Subject<IdentityAuditEvent>(),
          },
          mailer,
        ),
    },
    { provide: IDENTITY_ACCESS, useExisting: IdentityService },
    IdentityHttpAdapter,
    { provide: APP_GUARD, useClass: IdentityGuard },
  ],
  exports: [IDENTITY_ACCESS, ACCOUNT_ACCESS, ACCOUNT_REMOVAL, ACCOUNT_PROVISIONING],
})
export class IdentityModule {}
