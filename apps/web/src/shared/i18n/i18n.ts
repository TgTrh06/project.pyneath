import { useSyncExternalStore } from 'react';
import type { LocalePreference } from '@verune/contracts';
import { readBrandValue } from '../brandStorage';

export type AppLocale = LocalePreference;

export const localeKey = 'verune.locale';

export const validLocale = (value: unknown): AppLocale =>
  value === 'en' ? 'en' : 'vi';

let currentLocale: AppLocale = 'vi';
const listeners = new Set<() => void>();
let initialized = false;

function applyLocale() {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = currentLocale;
  }
  listeners.forEach(listener => listener());
}

export function initializeLocale() {
  if (initialized) return;
  initialized = true;
  try {
    const stored = readBrandValue(localStorage, localeKey);
    currentLocale = stored ? validLocale(stored) : 'vi';
  } catch {
    currentLocale = 'vi';
  }
  applyLocale();
}

export function getLocale(): AppLocale {
  return currentLocale;
}

export function setLocale(next: AppLocale) {
  const normalized = validLocale(next);
  currentLocale = normalized;
  try {
    localStorage.setItem(localeKey, normalized);
  } catch {
    // Storage unavailable
  }
  applyLocale();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLocale(): [AppLocale, (next: AppLocale) => void] {
  const locale = useSyncExternalStore(
    subscribe,
    () => currentLocale,
    () => currentLocale,
  );
  return [locale, setLocale];
}

export function biText(locale: AppLocale, vi: string, en: string): string {
  return locale === 'en' ? en : vi;
}

export function useI18n() {
  const [locale, updateLocale] = useLocale();
  return {
    locale,
    isEn: locale === 'en',
    setLocale: updateLocale,
    bi: (vi: string, en: string) => (locale === 'en' ? en : vi),
  };
}
