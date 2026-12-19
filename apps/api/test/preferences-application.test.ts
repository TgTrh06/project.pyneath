import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PreferencesService } from '../src/modules/preferences/application/preferences.service';
import type { PreferencesRepository } from '../src/modules/preferences/application/preferences.ports';
import type { PreferencesRecord } from '../src/modules/preferences/domain/preferences';

test('preference updates persist theme, palette, OCR threshold, and locale cleanly', async () => {
  const now = new Date('2026-12-19T00:00:00Z');
  const row: PreferencesRecord = {
    userId: 'owner',
    theme: 'system',
    palette: 'pine',
    ocrConfidenceThreshold: 85,
    locale: 'vi',
    updatedAt: now,
  };
  let fail = true;
  const repository: PreferencesRepository = {
    get: async () => row,
    save: async (_userId, patch, date) => {
      assert.deepEqual(patch, { palette: 'coastal', ocrConfidenceThreshold: 92, locale: 'en' });
      assert.equal(date, now);
      if (fail) throw new Error('fixture persistence failure');
      return { ...row, ...patch };
    },
  };
  const service = new PreferencesService(repository, { now: () => now });
  await assert.rejects(
    service.update('owner', { palette: 'coastal', ocrConfidenceThreshold: 92, locale: 'en' }),
    /fixture persistence/,
  );
  fail = false;
  const saved = await service.update('owner', { palette: 'coastal', ocrConfidenceThreshold: 92, locale: 'en' });
  assert.deepEqual(saved, {
    theme: 'system',
    palette: 'coastal',
    ocrConfidenceThreshold: 92,
    locale: 'en',
  });
});
