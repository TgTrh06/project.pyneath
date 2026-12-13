import type { Preferences } from '@pyneath/contracts';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type { PreferencesPatch, PreferencesRecord } from '../domain/preferences';

export interface PreferencesAccess {
  get(accountId: string): Promise<Preferences>;
}

export const PREFERENCES_ACCESS = Symbol('PREFERENCES_ACCESS');

export interface PreferencesRepository {
  get(accountId: string, context?: TransactionContext): Promise<PreferencesRecord | undefined>;
  save(accountId: string, patch: PreferencesPatch, now: Date): Promise<PreferencesRecord>;
}

export interface PreferencesPrivacyAccess {
  exportPreferences(accountId: string): Promise<PreferencesRecord | null>;
}
