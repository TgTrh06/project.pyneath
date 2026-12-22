import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request } from 'express';
import { PreferencesController } from '../src/modules/preferences/presentation/preferences.controller';
import type { PreferencesService } from '../src/modules/preferences/application/preferences.service';
import type { ReconciliationRepository } from '../src/modules/reconciliation/public-api';

test('personal OCR preference cannot weaken organization floor and legacy lower preferences are clamped on read', async () => {
  let value = 70, floor = 85, writes = 0;
  const preferences = { get: async () => ({ theme: 'light', palette: 'pine', locale: 'vi', ocrConfidenceThreshold: value }),
    update: async (_id: string, patch: { ocrConfidenceThreshold?: number }) => { writes++; value = patch.ocrConfidenceThreshold ?? value; } } as unknown as PreferencesService;
  const repository = { ensureDefaultTolerancePolicy: async (organizationId: string) => { assert.equal(organizationId, 'organization-a'); return { ocrRequiredThreshold: floor }; } } as unknown as ReconciliationRepository;
  const controller = new PreferencesController(preferences, repository);
  const request = { principal: { id: 'user', organizationId: 'organization-a' }, body: {} } as unknown as Request;
  assert.equal((await controller.get(request)).preferences.ocrConfidenceThreshold, 85);
  request.body = { ocrConfidenceThreshold: 84 }; await assert.rejects(controller.update(request)); assert.equal(writes, 0);
  request.body = { ocrConfidenceThreshold: 95 }; assert.equal((await controller.update(request)).preferences.ocrConfidenceThreshold, 95);
  floor = 99; assert.equal((await controller.get(request)).preferences.ocrConfidenceThreshold, 99);
});
