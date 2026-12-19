import type { Preferences } from '@pyneath/contracts';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type { PreferencesPatch, PreferencesRecord } from '../domain/preferences';

export interface PreferencesAccess {
  get(userId: string): Promise<Preferences>;
}

export const PREFERENCES_ACCESS = Symbol('PREFERENCES_ACCESS');

export interface PreferencesRepository {
  get(userId: string, context?: TransactionContext): Promise<PreferencesRecord | undefined>;
  save(
    userId: string,
    patch: PreferencesPatch,
    now: Date,
    context?: TransactionContext,
  ): Promise<PreferencesRecord>;
}
