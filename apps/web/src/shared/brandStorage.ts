// Verune-only storage keys (legacy migration fallbacks removed during Verune standardization).
export function legacyStorageKey(_key: string): string | undefined {
  return undefined;
}

export function readBrandValue(storage: Storage, key: string): string | null {
  return storage.getItem(key);
}
