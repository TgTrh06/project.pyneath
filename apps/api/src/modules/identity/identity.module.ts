import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Subject } from 'rxjs';
import { DatabaseModule } from '../../platform/database/database.module';
import { DrizzleIdentityRepository } from './infrastructure/identity.repository';
import { identityCrypto } from './infrastructure/identity-crypto';
import { IdentityService } from './application/identity.service';
import { IDENTITY_ACCESS, IDENTITY_REPOSITORY, type IdentityRepository } from './application/identity.ports';
import { IdentityController } from './presentation/identity.controller';
import { IdentityGuard } from './presentation/identity.guard';
import { IdentityHttpAdapter } from './presentation/identity-http.adapter';
import { ACCOUNT_ACCESS, ACCOUNT_PROVISIONING, ACCOUNT_REMOVAL, ORGANIZATION_SETUP_ACCESS } from './application/account.ports';
import { DrizzleAccountRepository } from './infrastructure/account.repository';

@Module({
  imports: [DatabaseModule], controllers: [IdentityController],
  providers: [DrizzleIdentityRepository, DrizzleAccountRepository, { provide: ACCOUNT_ACCESS, useExisting: DrizzleAccountRepository },
    { provide: ACCOUNT_REMOVAL, useExisting: DrizzleAccountRepository },
    { provide: ACCOUNT_PROVISIONING, useExisting: DrizzleAccountRepository },
    { provide: ORGANIZATION_SETUP_ACCESS, useExisting: DrizzleAccountRepository },
    { provide: IDENTITY_REPOSITORY, useExisting: DrizzleIdentityRepository },
    { provide: IdentityService, inject: [IDENTITY_REPOSITORY], useFactory: (repository: IdentityRepository) =>
      new IdentityService(repository, identityCrypto, { now: () => new Date() }, { revokedSessions: new Subject<string>(), deletedAccounts: new Subject<string>() }) },
    { provide: IDENTITY_ACCESS, useExisting: IdentityService },
    IdentityHttpAdapter, { provide: APP_GUARD, useClass: IdentityGuard },
  ],
  exports: [IDENTITY_ACCESS, ACCOUNT_ACCESS, ACCOUNT_REMOVAL, ACCOUNT_PROVISIONING, ORGANIZATION_SETUP_ACCESS],
})
export class IdentityModule {}
