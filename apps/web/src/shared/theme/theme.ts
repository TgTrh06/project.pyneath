import { useSyncExternalStore } from 'react';
import { readBrandValue } from '../brandStorage';

export type Theme = 'system' | 'light' | 'dark';

export const themeKey = 'pyneath.theme';

export const validTheme = (value: unknown): Theme =>
  value === 'light' || value === 'dark' ? value : 'system';

export const resolveTheme = (value: Theme, dark: boolean) =>
  value === 'system' ? (dark ? 'dark' : 'light') : value;

let preference: Theme = 'system';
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
      ?.setAttribute('content', resolved === 'dark' ? '#0B1120' : '#F8FAFC');
  }
  listeners.forEach(listener => listener());
}

export function initializeTheme() {
  if (initialized) return;
  initialized = true;
  try {
    preference = validTheme(readBrandValue(localStorage, themeKey));
  } catch {
    preference = 'system';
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

export function useTheme(): [Theme, (value: Theme) => void] {
  const current = useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => preference,
    () => 'system' as Theme,
  );
  return [current, setTheme];
}

export function useResolvedTheme(): 'light' | 'dark' {
  const [current] = useTheme();
  return resolveTheme(current, safeMatchMediaDark());
}
