import { request, mutation } from '../transport';
import type { Preferences, UpdatePreferences } from '@pyneath/contracts';

export const getPreferences = () => request<{ preferences: Preferences }>('/me/preferences');

export const updatePreferences = (value: UpdatePreferences) =>
  mutation<{ preferences: Preferences }>('/me/preferences', 'PATCH', value);
