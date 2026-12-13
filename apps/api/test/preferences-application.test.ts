import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PreferencesService } from '../src/modules/preferences/application/preferences.service';
import type { PreferencesRepository } from '../src/modules/preferences/application/preferences.ports';
import type { PreferencesRecord } from '../src/modules/preferences/domain/preferences';

test('preference updates persist focus preset values cleanly', async () => {
  const now = new Date('2026-11-08T00:00:00Z');
  const row: PreferencesRecord = {
    accountId: 'owner',
    presetDurationMinutes: 25,
    presetSoundscapeId: 'rain',
    updatedAt: now,
  };
  let fail = true;
  const repository: PreferencesRepository = {
    get: async () => row,
    save: async (_accountId, patch, date) => {
      assert.deepEqual(patch, { presetDurationMinutes: 50, presetSoundscapeId: 'forest' });
      assert.equal(date, now);
      if (fail) throw new Error('fixture persistence failure');
      return { ...row, ...patch };
    },
  };
  const service = new PreferencesService(repository, { now: () => now });
  await assert.rejects(
    service.update('owner', { focusPreset: { durationMinutes: 50, soundscapeId: 'forest' } }),
    /fixture persistence/,
  );
  fail = false;
  const saved = await service.update('owner', { focusPreset: { durationMinutes: 50, soundscapeId: 'forest' } });
  assert.deepEqual(saved.focusPreset, { durationMinutes: 50, soundscapeId: 'forest' });
});
