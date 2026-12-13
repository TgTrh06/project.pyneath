import type { Preferences, UpdatePreferences } from '@pyneath/contracts';
import type { Clock } from '../../../shared/kernel/clock';
import { defaultPreferences, preferencePatch, projectPreferences } from '../domain/preferences';
import type { PreferencesAccess, PreferencesRepository } from './preferences.ports';

export class PreferencesService implements PreferencesAccess {
  async exportPreferences(accountId: string) {
    return (await this.repository.get(accountId)) ?? null;
  }

  constructor(
    private readonly repository: DrizzlePreferencesAccessRepository | PreferencesRepository,
    private readonly clock: Clock,
  ) {}

  async get(accountId: string): Promise<Preferences> {
    const row = await this.repository.get(accountId);
    return row ? projectPreferences(row) : { ...defaultPreferences };
  }

  async update(accountId: string, patch: UpdatePreferences): Promise<Preferences> {
    const saved = await this.repository.save(accountId, preferencePatch(patch), this.clock.now());
    return projectPreferences(saved);
  }
}

type DrizzlePreferencesAccessRepository = PreferencesRepository;
