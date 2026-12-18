import { Subject } from 'rxjs';
import type { ApiConfig } from '../../src/platform/config/api-config';
import type { DatabaseService } from '../../src/platform/database/database.service';
import { PostgresUnitOfWork } from '../../src/platform/database/postgres-unit-of-work';
import type { IdentityRepository } from '../../src/modules/identity/application/identity.ports';
import { IdentityService } from '../../src/modules/identity/application/identity.service';
import { DrizzleAccountRepository } from '../../src/modules/identity/infrastructure/account.repository';
import { identityCrypto } from '../../src/modules/identity/infrastructure/identity-crypto';
import { DrizzleIdentityRepository } from '../../src/modules/identity/infrastructure/identity.repository';
import { IdentityHttpAdapter } from '../../src/modules/identity/presentation/identity-http.adapter';
import type { AccountRemoval, IdentityAccess } from '../../src/modules/identity/public-api';
import { PreferencesService } from '../../src/modules/preferences/application/preferences.service';
import { DrizzlePreferencesRepository } from '../../src/modules/preferences/infrastructure/preferences.repository';
import { PrivacyService } from '../../src/modules/privacy/application/privacy.service';
import { DrizzleProfileRepository } from '../../src/modules/profile/infrastructure/profile.repository';
import { SocraticService } from '../../src/modules/socratic/application/socratic.service';
import { HttpSocraticAgentClient } from '../../src/modules/socratic/infrastructure/socratic-agent.client';
import { DrizzleSocraticRepository } from '../../src/modules/socratic/infrastructure/socratic.repository';
import { readApiConfig } from '../../src/platform/config/api-config';

const transactionOwners = new WeakMap<DatabaseService, PostgresUnitOfWork>();
export function transactionsFor(database: DatabaseService) {
  let transactions = transactionOwners.get(database);
  if (!transactions) {
    transactions = new PostgresUnitOfWork(database);
    transactionOwners.set(database, transactions);
  }
  return transactions;
}

export function createIdentityStore(database: DatabaseService) {
  return new DrizzleIdentityRepository(transactionsFor(database));
}

export function createIdentity(store: IdentityRepository, config: ApiConfig) {
  return new IdentityHttpAdapter(
    new IdentityService(store, identityCrypto, { now: () => new Date() }, {
      revokedSessions: new Subject<string>(),
      deletedAccounts: new Subject<string>(),
    }),
    config,
  );
}

export function createPreferences(database: DatabaseService) {
  const transactions = transactionsFor(database);
  return new PreferencesService(new DrizzlePreferencesRepository(transactions), { now: () => new Date() });
}

export function createSocratic(database: DatabaseService) {
  const transactions = transactionsFor(database);
  return new SocraticService(
    new DrizzleSocraticRepository(transactions),
    new HttpSocraticAgentClient(readApiConfig({})),
    { emitSessionUpdated: () => undefined, emitMasteryUpdated: () => undefined },
    new DrizzleAccountRepository(transactions),
    transactions,
    { now: () => new Date() },
  );
}

export function createPrivacy(database: DatabaseService, identity: IdentityAccess, accountRemoval?: AccountRemoval) {
  const transactions = transactionsFor(database);
  const socratic = createSocratic(database);
  return new PrivacyService(
    {
      preferences: createPreferences(database),
      profile: new DrizzleProfileRepository(transactions),
      socratic,
    },
    accountRemoval ?? new DrizzleAccountRepository(transactions),
    identity,
    transactions,
    { now: () => new Date() },
  );
}
