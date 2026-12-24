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
import { PreferencesService } from '../../src/modules/preferences/application/preferences.service';
import { DrizzlePreferencesRepository } from '../../src/modules/preferences/infrastructure/preferences.repository';
import { DrizzleExpensesRepository } from '../../src/modules/expenses/infrastructure/expenses.repository';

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

export function createAccountProvisioning(database: DatabaseService) {
  return new DrizzleAccountRepository(transactionsFor(database));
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

export function createExpensesRepo(database: DatabaseService) {
  return new DrizzleExpensesRepository(transactionsFor(database));
}
