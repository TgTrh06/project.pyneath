import type { Preferences, UpdatePreferences } from '@pyneath/contracts';
import type { Clock } from '../../../shared/kernel/clock';
import { defaultPreferences, preferencePatch, projectPreferences } from '../domain/preferences';
import type { PreferencesAccess, PreferencesRepository } from './preferences.ports';

export class PreferencesService implements PreferencesAccess {
  constructor(
    private readonly repository: PreferencesRepository,
    private readonly clock: Clock,
  ) {}

  async get(userId: string): Promise<Preferences> {
    const row = await this.repository.get(userId);
    return row ? projectPreferences(row) : { ...defaultPreferences };
  }

  async update(userId: string, patch: UpdatePreferences): Promise<Preferences> {
    const saved = await this.repository.save(userId, preferencePatch(patch), this.clock.now());
    return projectPreferences(saved);
  }
}
