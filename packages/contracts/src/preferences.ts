import { z } from 'zod';

export const themeSchema = z.enum(['system', 'light', 'dark']);
export const paletteIdSchema = z.enum(['pine', 'coastal', 'cedar', 'slate', 'berry']);
export const localeSchema = z.enum(['vi', 'en']);

export const preferencesSchema = z.object({
  theme: themeSchema.default('system'),
  palette: paletteIdSchema.default('pine'),
  ocrConfidenceThreshold: z.number().int().min(50).max(99).default(85),
  locale: localeSchema.default('vi'),
});

export const updatePreferencesSchema = preferencesSchema
  .partial()
  .strict()
  .refine(value => Object.values(value).some(field => field !== undefined), {
    message: 'Cần ít nhất một trường tùy chọn để cập nhật',
  });

export type ThemePreference = z.infer<typeof themeSchema>;
export type PaletteIdPreference = z.infer<typeof paletteIdSchema>;
export type LocalePreference = z.infer<typeof localeSchema>;
export type Preferences = z.infer<typeof preferencesSchema>;
export type UpdatePreferences = z.infer<typeof updatePreferencesSchema>;
