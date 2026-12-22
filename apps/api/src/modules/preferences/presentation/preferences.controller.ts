import { Controller, Get, Patch, Req, Inject } from '@nestjs/common';
import type { Request } from 'express';
import { updatePreferencesSchema } from '@pyneath/contracts';
import { body, principal } from '../../../platform/http/request';
import { RECONCILIATION_REPOSITORY, type ReconciliationRepository } from '../../reconciliation/public-api';
import { BusinessError } from '../../../shared/kernel/business-error';
import { PreferencesService } from '../application/preferences.service';

@Controller('api/v1/me/preferences')
export class PreferencesController {
  constructor(private readonly preferences: PreferencesService, @Inject(RECONCILIATION_REPOSITORY) private readonly reconciliation: ReconciliationRepository) {}

  @Get()
  async get(@Req() request: Request) {
    const actor = principal(request);
    const policy = await this.reconciliation.ensureDefaultTolerancePolicy(actor.organizationId);
    const preferences = await this.preferences.get(actor.id);
    return { preferences: { ...preferences, ocrConfidenceThreshold: Math.max(preferences.ocrConfidenceThreshold, policy.ocrRequiredThreshold ?? 85) }, reviewPolicy: { ocrRequiredThreshold: policy.ocrRequiredThreshold ?? 85 } };
  }

  @Patch()
  async update(@Req() request: Request) {
    const actor = principal(request), patch = body(updatePreferencesSchema, request);
    const policy = await this.reconciliation.ensureDefaultTolerancePolicy(actor.organizationId);
    if (patch.ocrConfidenceThreshold !== undefined && patch.ocrConfidenceThreshold < (policy.ocrRequiredThreshold ?? 85)) throw new BusinessError('VALIDATION_FAILED');
    await this.preferences.update(actor.id, patch);
    return this.get(request);
  }
}
