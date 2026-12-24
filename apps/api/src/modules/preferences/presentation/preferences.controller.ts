import { Controller, Get, Patch, Req } from '@nestjs/common';
import type { Request } from 'express';
import { updatePreferencesSchema } from '@verune/contracts';
import { body, principal } from '../../../platform/http/request';
import { PreferencesService } from '../application/preferences.service';

const DEFAULT_OCR_REQUIRED_THRESHOLD = 85;

@Controller('api/v1/me/preferences')
export class PreferencesController {
  constructor(private readonly preferences: PreferencesService) {}

  @Get()
  async get(@Req() request: Request) {
    const actor = principal(request);
    const preferences = await this.preferences.get(actor.id);
    return {
      preferences,
      reviewPolicy: { ocrRequiredThreshold: DEFAULT_OCR_REQUIRED_THRESHOLD },
    };
  }

  @Patch()
  async update(@Req() request: Request) {
    const actor = principal(request);
    const patch = body(updatePreferencesSchema, request);
    await this.preferences.update(actor.id, patch);
    return this.get(request);
  }
}
