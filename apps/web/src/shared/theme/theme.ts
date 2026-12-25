import { useSyncExternalStore } from 'react';
import { readBrandValue } from '../brandStorage';

export type Theme = 'system' | 'light' | 'dark';

export const themeKey = 'verune.theme';

export const validTheme = (value: unknown): Theme =>
  value === 'light' || value === 'dark' || value === 'system' ? value : 'light';

export const resolveTheme = (value: Theme, dark: boolean) =>
  value === 'system' ? (dark ? 'dark' : 'light') : value;

let preference: Theme = 'light';
const listeners = new Set<() => void>();
let initialized = false;

function safeMatchMediaDark(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

function apply() {
  const resolved = resolveTheme(preference, safeMatchMediaDark());
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', resolved === 'dark' ? '#121816' : '#f8f7f2');
  }
  listeners.forEach(listener => listener());
}

export function initializeTheme() {
  if (initialized) return;
  initialized = true;
  try {
    const stored = readBrandValue(localStorage, themeKey);
    preference = stored ? validTheme(stored) : 'light';
  } catch {
    preference = 'light';
  }
  apply();
  try {
    matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
      if (preference === 'system') apply();
    });
  } catch {
    // Environments without matchMedia listeners
  }
}

export function getTheme(): Theme {
  return preference;
}

export function setTheme(value: Theme) {
  preference = validTheme(value);
  try {
    localStorage.setItem(themeKey, preference);
  } catch {
    // Storage unavailable
  }
  apply();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme(): [Theme, (value: Theme) => void] {
  const current = useSyncExternalStore(
    subscribe,
    () => preference,
    () => 'light' as Theme,
  );
  return [current, setTheme];
}

export function useResolvedTheme(): 'light' | 'dark' {
  return useSyncExternalStore(
    subscribe,
    () => resolveTheme(preference, safeMatchMediaDark()),
    () => 'light',
  );
}
