import type { Preferences, UpdatePreferences } from '@pyneath/contracts';

export interface PreferencesRecord {
  accountId: string;
  presetDurationMinutes: number | null;
  presetSoundscapeId: string | null;
  updatedAt: Date;
}

export type PreferencesPatch = Partial<Pick<PreferencesRecord, 'presetDurationMinutes' | 'presetSoundscapeId'>>;

export const defaultPreferences: Preferences = { focusPreset: null };

export function preferencePatch(patch: UpdatePreferences): PreferencesPatch {
  return {
    ...(patch.focusPreset !== undefined
      ? {
          presetDurationMinutes: patch.focusPreset?.durationMinutes ?? null,
          presetSoundscapeId: patch.focusPreset?.soundscapeId ?? null,
        }
      : {}),
  };
}

export function projectPreferences(row: PreferencesRecord): Preferences {
  return {
    focusPreset:
      row.presetDurationMinutes === null
        ? null
        : {
            durationMinutes: row.presetDurationMinutes as 5 | 10 | 25 | 50,
            soundscapeId: row.presetSoundscapeId as 'rain' | 'forest' | 'stream' | null,
          },
  };
}
