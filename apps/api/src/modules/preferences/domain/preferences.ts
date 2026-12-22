import type { LocalePreference, PaletteIdPreference, Preferences, ThemePreference, UpdatePreferences } from '@pyneath/contracts';

export interface PreferencesRecord {
  userId: string;
  theme: string;
  palette: string;
  ocrConfidenceThreshold: number;
  locale: string;
  updatedAt: Date;
}

export type PreferencesPatch = Partial<
  Pick<PreferencesRecord, 'theme' | 'palette' | 'ocrConfidenceThreshold' | 'locale'>
>;

export const defaultPreferences: Preferences = {
  theme: 'system',
  palette: 'pine',
  ocrConfidenceThreshold: 85,
  locale: 'vi',
};

export function preferencePatch(patch: UpdatePreferences): PreferencesPatch {
  return {
    ...(patch.theme !== undefined ? { theme: patch.theme } : {}),
    ...(patch.palette !== undefined ? { palette: patch.palette } : {}),
    ...(patch.ocrConfidenceThreshold !== undefined
      ? { ocrConfidenceThreshold: patch.ocrConfidenceThreshold }
      : {}),
    ...(patch.locale !== undefined ? { locale: patch.locale } : {}),
  };
}

export function projectPreferences(row: PreferencesRecord): Preferences {
  return {
    theme: (['system', 'light', 'dark'].includes(row.theme) ? row.theme : 'system') as ThemePreference,
    palette: (['pine', 'coastal', 'cedar', 'slate', 'berry'].includes(row.palette)
      ? row.palette
      : 'pine') as PaletteIdPreference,
    ocrConfidenceThreshold:
      Number.isInteger(row.ocrConfidenceThreshold) &&
      row.ocrConfidenceThreshold >= 50 &&
      row.ocrConfidenceThreshold <= 99
        ? row.ocrConfidenceThreshold
        : 85,
    locale: (row.locale === 'en' ? 'en' : 'vi') as LocalePreference,
  };
}
