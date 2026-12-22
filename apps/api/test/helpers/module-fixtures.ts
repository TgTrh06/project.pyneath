import { Subject } from 'rxjs';
import { readApiConfig, type ApiConfig } from '../../src/platform/config/api-config';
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
import { ReconciliationService } from '../../src/modules/reconciliation/application/reconciliation.service';
import { ShowcaseService } from '../../src/modules/reconciliation/application/showcase.service';
import { HttpReconciliationAgentClient } from '../../src/modules/reconciliation/infrastructure/agent-client';
import { HybridDocumentStorage } from '../../src/modules/reconciliation/infrastructure/document-storage';
import { InMemoryReconciliationEvents } from '../../src/modules/reconciliation/infrastructure/reconciliation-events';
import { DrizzleReconciliationRepository } from '../../src/modules/reconciliation/infrastructure/reconciliation.repository';
import { SafeAdmZipExtractor } from '../../src/modules/reconciliation/infrastructure/zip-extractor';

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

export function createReconciliation(database: DatabaseService, config: ApiConfig = readApiConfig({})) {
  const transactions = transactionsFor(database);
  return new ReconciliationService(
    new DrizzleReconciliationRepository(transactions),
    new HybridDocumentStorage(config),
    new SafeAdmZipExtractor(),
    new HttpReconciliationAgentClient(config),
    new InMemoryReconciliationEvents(),
    transactions,
    { now: () => new Date() },
  );
}

export function createShowcase(database: DatabaseService, config: ApiConfig = readApiConfig({})) {
  const transactions = transactionsFor(database);
  return new ShowcaseService(
    new DrizzleReconciliationRepository(transactions),
    new DrizzleAccountRepository(transactions),
    new HttpReconciliationAgentClient(config),
    transactions,
    { now: () => new Date() },
  );
}
