import { randomUUID } from 'node:crypto';
import { Subject } from 'rxjs';
import type { ApiConfig } from '../../src/platform/config/api-config';
import type { DatabaseService } from '../../src/platform/database/database.service';
import { PostgresUnitOfWork } from '../../src/platform/database/postgres-unit-of-work';
import { AnalyticsService } from '../../src/modules/analytics/application/analytics.service';
import { DrizzleAnalyticsRepository } from '../../src/modules/analytics/infrastructure/analytics.repository';
import type { Analytics } from '../../src/modules/analytics/public-api';
import { FocusService } from '../../src/modules/focus/application/focus.service';
import type { PresenceChange } from '../../src/modules/focus/domain/focus';
import { DrizzleFocusRepository } from '../../src/modules/focus/infrastructure/focus.repository';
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
import { SeedService } from '../../src/modules/seed/application/seed.service';
import { DrizzleSeedRepository } from '../../src/modules/seed/infrastructure/seed.repository';

const transactionOwners = new WeakMap<DatabaseService, PostgresUnitOfWork>();
export function transactionsFor(database: DatabaseService) {
  let transactions = transactionOwners.get(database);
  if (!transactions) {
    transactions = new PostgresUnitOfWork(database);
    transactionOwners.set(database, transactions);
  }
  return transactions;
}

export function createFocus(database: DatabaseService, analytics: Analytics) {
  const transactions = transactionsFor(database);
  return new FocusService(
    new DrizzleFocusRepository(transactions),
    transactions,
    createSeeds(database),
    analytics,
    { now: () => new Date() },
    { changes: new Subject<string>(), presenceChanges: new Subject<PresenceChange>() },
  );
}

export function createAnalytics(database: DatabaseService) {
  const transactions = transactionsFor(database);
  return new AnalyticsService(new DrizzleAnalyticsRepository(transactions), transactions, { now: () => new Date() }, randomUUID);
}

export function createSeeds(database: DatabaseService) {
  return new SeedService(new DrizzleSeedRepository(transactionsFor(database)), { now: () => new Date() });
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

export function createPrivacy(database: DatabaseService, identity: IdentityAccess, accountRemoval?: AccountRemoval) {
  const transactions = transactionsFor(database);
  return new PrivacyService(
    {
      focus: new DrizzleFocusRepository(transactions),
      preferences: createPreferences(database),
      profile: new DrizzleProfileRepository(transactions),
      seeds: createSeeds(database),
    },
    accountRemoval ?? new DrizzleAccountRepository(transactions),
    identity,
    transactions,
    { now: () => new Date() },
  );
}
