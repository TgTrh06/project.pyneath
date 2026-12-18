import { useSyncExternalStore } from 'react';

export interface GamePreferences {
  autoPhaseTheme: boolean;
  cinematicOverlays: boolean;
  autoFlowDefault: boolean;
  sfxEnabled: boolean;
  ttsNarratorEnabled: boolean;
}

const STORAGE_KEY = 'pyneath.gamePrefs';

const DEFAULT_PREFS: GamePreferences = {
  autoPhaseTheme: true,
  cinematicOverlays: true,
  autoFlowDefault: true,
  sfxEnabled: true,
  ttsNarratorEnabled: false,
};

let currentPrefs: GamePreferences = loadStoredPrefs();
const listeners = new Set<() => void>();

function loadStoredPrefs(): GamePreferences {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_PREFS;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<GamePreferences>;
    return {
      autoPhaseTheme: typeof parsed.autoPhaseTheme === 'boolean' ? parsed.autoPhaseTheme : DEFAULT_PREFS.autoPhaseTheme,
      cinematicOverlays:
        typeof parsed.cinematicOverlays === 'boolean' ? parsed.cinematicOverlays : DEFAULT_PREFS.cinematicOverlays,
      autoFlowDefault:
        typeof parsed.autoFlowDefault === 'boolean' ? parsed.autoFlowDefault : DEFAULT_PREFS.autoFlowDefault,
      sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : DEFAULT_PREFS.sfxEnabled,
      ttsNarratorEnabled:
        typeof parsed.ttsNarratorEnabled === 'boolean' ? parsed.ttsNarratorEnabled : DEFAULT_PREFS.ttsNarratorEnabled,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function getGamePreferences(): GamePreferences {
  return currentPrefs;
}

export function updateGamePreferences(patch: Partial<GamePreferences>): GamePreferences {
  currentPrefs = { ...currentPrefs, ...patch };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(currentPrefs));
    }
  } catch {
    // Storage is optional.
  }
  listeners.forEach(listener => listener());
  return currentPrefs;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useGamePreferences(): GamePreferences {
  return useSyncExternalStore(subscribe, getGamePreferences, getGamePreferences);
}
