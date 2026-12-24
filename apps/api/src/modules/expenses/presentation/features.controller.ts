import { Controller, Get, Patch, Req } from '@nestjs/common';
import type { Request } from 'express';
import { featureFlagsOverrideSchema } from '@verune/contracts';
import { body, principal } from '../../../platform/http/request';
import { ExpensesService } from '../application/expenses.service';

@Controller('api/v1/features')
export class FeaturesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  async get(@Req() req: Request) {
    return this.expenses.getFeatures(principal(req));
  }

  @Patch()
  async update(@Req() req: Request) {
    return this.expenses.updateFeatures(principal(req), body(featureFlagsOverrideSchema, req));
  }
}
