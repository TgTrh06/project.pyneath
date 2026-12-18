import { useSyncExternalStore } from 'react';
import { readBrandValue } from '../brandStorage';

export type Theme = 'system' | 'light' | 'dark';
export type PaletteId = 'pine' | 'coastal' | 'cedar' | 'slate' | 'berry';

export interface PaletteOption {
  id: PaletteId;
  name: string;
  tagline: string;
  outerSwatch: string;
  accentLight: string;
  accentDark: string;
}

export const PALETTES: readonly PaletteOption[] = [
  {
    id: 'pine',
    name: 'Pine Canopy',
    tagline: 'Xanh rừng nguyên bản',
    outerSwatch: '#1d3e2e',
    accentLight: '#2c553b',
    accentDark: '#8ec396',
  },
  {
    id: 'coastal',
    name: 'Coastal Mist',
    tagline: 'Xanh ngọc trầm dịu mắt',
    outerSwatch: '#173c46',
    accentLight: '#165a68',
    accentDark: '#6cc2d1',
  },
  {
    id: 'cedar',
    name: 'Cedar Warmth',
    tagline: 'Gỗ tuyết tùng ấm áp',
    outerSwatch: '#432b1c',
    accentLight: '#7c4421',
    accentDark: '#e4a875',
  },
  {
    id: 'slate',
    name: 'Nordic Slate',
    tagline: 'Xám xanh chính xác',
    outerSwatch: '#253344',
    accentLight: '#2e4a6b',
    accentDark: '#8cb3df',
  },
  {
    id: 'berry',
    name: 'Dusk Berry',
    tagline: 'Tím mận chiều tĩnh lặng',
    outerSwatch: '#3c2238',
    accentLight: '#6d335c',
    accentDark: '#df9ac7',
  },
];

export const themeKey = 'pyneath.theme';
export const paletteKey = 'pyneath.palette';

export const validTheme = (value: unknown): Theme =>
  value === 'light' || value === 'dark' ? value : 'system';

export const validPalette = (value: unknown): PaletteId =>
  value === 'coastal' || value === 'cedar' || value === 'slate' || value === 'berry' ? value : 'pine';

export const resolveTheme = (value: Theme, dark: boolean) =>
  value === 'system' ? (dark ? 'dark' : 'light') : value;

let preference: Theme = 'system';
let palettePreference: PaletteId = 'pine';
let phaseThemeOverride: 'light' | 'dark' | null = null;
const listeners = new Set<() => void>();
const paletteListeners = new Set<() => void>();
let initialized = false;

function safeMatchMediaDark(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

function apply() {
  const resolved = phaseThemeOverride ?? resolveTheme(preference, safeMatchMediaDark());
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.dataset.palette = palettePreference;
    document.documentElement.style.colorScheme = resolved;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', resolved === 'dark' ? '#18241e' : '#fafaf7');
  }
  listeners.forEach(listener => listener());
  paletteListeners.forEach(listener => listener());
}

/** Temporarily override Light/Dark theme for Werewolf Day/Night phase without overwriting persisted user theme. */
export function setPhaseThemeOverride(
  mode: 'light' | 'dark' | null,
  originEl?: HTMLElement | null,
): void {
  if (phaseThemeOverride === mode) return;
  runThemeTransition(originEl, () => {
    phaseThemeOverride = mode;
    apply();
  });
}

export function initializeTheme() {
  if (initialized) return;
  initialized = true;
  try {
    preference = validTheme(readBrandValue(localStorage, themeKey));
    const storedPalette = localStorage.getItem(paletteKey);
    palettePreference = validPalette(storedPalette);
  } catch {
    // Storage is optional.
  }
  if (typeof matchMedia === 'function') {
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
      if (event.key === themeKey || event.key === null) {
        preference = validTheme(event.newValue);
        apply();
      }
      if (event.key === paletteKey || event.key === null) {
        palettePreference = validPalette(event.newValue);
        apply();
      }
    });
  }
  apply();
}

export function setTheme(value: Theme) {
  preference = validTheme(value);
  try {
    localStorage.setItem(themeKey, preference);
  } catch {
    // Keep the in-memory choice.
  }
  apply();
}

export function setPalette(value: PaletteId) {
  palettePreference = validPalette(value);
  try {
    localStorage.setItem(paletteKey, palettePreference);
  } catch {
    // Keep the in-memory choice.
  }
  apply();
}

export function runThemeTransition(
  originEl: HTMLElement | null | undefined,
  mutate: () => void,
): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    mutate();
    return;
  }

  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { ready: Promise<void> };
  };

  if (reducedMotion || typeof doc.startViewTransition !== 'function') {
    mutate();
    return;
  }

  const rect = originEl?.getBoundingClientRect();
  const hasRect = Boolean(rect && rect.width > 0 && rect.height > 0);
  const x = hasRect ? rect!.left + rect!.width / 2 : window.innerWidth - 40;
  const y = hasRect ? rect!.top + rect!.height / 2 : 36;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  let mutated = false;
  const runMutate = () => {
    if (!mutated) {
      mutated = true;
      mutate();
    }
  };

  try {
    const transition = doc.startViewTransition(runMutate);
    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 460,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      })
      .catch(() => {});
  } catch {
    runMutate();
  }
}

export function useTheme() {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => preference,
    () => preference,
  );
}

export function usePalette() {
  return useSyncExternalStore(
    listener => {
      paletteListeners.add(listener);
      return () => {
        paletteListeners.delete(listener);
      };
    },
    () => palettePreference,
    () => palettePreference,
  );
}
