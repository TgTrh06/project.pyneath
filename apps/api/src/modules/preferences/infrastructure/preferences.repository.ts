import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type { PreferencesPatch } from '../domain/preferences';
import type { PreferencesRepository } from '../application/preferences.ports';
import { userPreferences } from './preferences.schema';

@Injectable()
export class DrizzlePreferencesRepository implements PreferencesRepository {
  constructor(private readonly transactions: PostgresUnitOfWork) {}

  async get(userId: string, context?: TransactionContext) {
    return (
      await this.transactions
        .reader(context)
        .select()
        .from(userPreferences)
        .where(eq(userPreferences.userId, userId))
    )[0];
  }

  async save(userId: string, patch: PreferencesPatch, now: Date, context?: TransactionContext) {
    return (
      await this.transactions
        .reader(context)
        .insert(userPreferences)
        .values({ userId, ...patch, updatedAt: now })
        .onConflictDoUpdate({ target: userPreferences.userId, set: { ...patch, updatedAt: now } })
        .returning()
    )[0];
  }
}
