import { describe, expect, it } from 'vitest';
import { readBrandValue } from './brandStorage';

function storage(seed: Record<string, string>, full = false): Storage {
  const values = new Map(Object.entries(seed));
  return { get length() { return values.size; }, key: i => [...values.keys()][i] ?? null,
    getItem: key => values.get(key) ?? null, removeItem: key => { values.delete(key); }, clear: () => values.clear(),
    setItem: (key, value) => { if (full) throw new Error('quota'); values.set(key, value); } };
}
describe('Verune local preference storage', () => {
  it('reads canonical Verune keys without legacy fallback', () => {
    const store = storage({
      'verune.theme': 'dark',
      'verune:solo-scene': 'new',
      'pine:unrelated': 'keep',
    });
    expect(readBrandValue(store, 'verune.theme')).toBe('dark');
    expect(readBrandValue(store, 'verune:solo-scene')).toBe('new');
    expect(readBrandValue(store, 'verune:unrelated')).toBeNull();
    expect(store.getItem('pine:unrelated')).toBe('keep');
  });
});
