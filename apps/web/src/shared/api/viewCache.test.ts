import { afterEach, describe, expect, it } from 'vitest';
import { invalidateViewCache, readViewCache, writeViewCache } from './viewCache';

describe('Session-scoped SWR viewCache', () => {
  afterEach(() => {
    invalidateViewCache();
  });

  it('stores and reads cached view data isolated by owner', () => {
    writeViewCache('org-1:user-a', 'overview', { total: 4 });
    writeViewCache('org-1:user-b', 'overview', { total: 9 });

    expect(readViewCache<{ total: number }>('org-1:user-a', 'overview')).toEqual({ total: 4 });
    expect(readViewCache<{ total: number }>('org-1:user-b', 'overview')).toEqual({ total: 9 });
    expect(readViewCache('org-1:user-a', 'missing')).toBeUndefined();
  });

  it('supports prefix invalidation, per-owner invalidation, and global clear', () => {
    writeViewCache('org-1:user-a', 'expenses:all', [1, 2]);
    writeViewCache('org-1:user-a', 'expense:abc', { id: 'abc' });
    writeViewCache('org-1:user-a', 'overview', { total: 2 });
    writeViewCache('org-1:user-b', 'overview', { total: 7 });

    invalidateViewCache('org-1:user-a', 'expense:');
    expect(readViewCache('org-1:user-a', 'expense:abc')).toBeUndefined();
    expect(readViewCache('org-1:user-a', 'expenses:all')).toEqual([1, 2]);

    invalidateViewCache('org-1:user-a');
    expect(readViewCache('org-1:user-a', 'expenses:all')).toBeUndefined();
    expect(readViewCache('org-1:user-a', 'overview')).toBeUndefined();
    expect(readViewCache('org-1:user-b', 'overview')).toEqual({ total: 7 });

    invalidateViewCache();
    expect(readViewCache('org-1:user-b', 'overview')).toBeUndefined();
  });
});
