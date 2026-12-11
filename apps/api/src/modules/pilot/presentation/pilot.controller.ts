import { Controller, Get, HttpCode, Inject, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { submitPilotEvaluationSchema } from '@pyneath/contracts';
import { body, principal } from '../../../platform/http/request';
import { PILOT_ACCESS, type PilotAccess } from '../application/pilot.ports';

@Controller('api/v1/me/pilot')
export class PilotController {
  constructor(@Inject(PILOT_ACCESS) private readonly pilot: PilotAccess) {}

  @Post('demo-seed')
  @HttpCode(200)
  async seedDemo(@Req() req: Request) {
    return { result: await this.pilot.seedDemoWorkspace(principal(req).id) };
  }

  @Get('summary')
  async summary(@Req() req: Request) {
    return this.pilot.getSummary(principal(req).id);
  }

  @Post('evaluation')
  @HttpCode(200)
  async submit(@Req() req: Request) {
    return { evaluation: await this.pilot.submitEvaluation(principal(req).id, body(submitPilotEvaluationSchema, req)) };
  }

  @Get('export')
  async exportAnonymized(@Req() req: Request) {
    principal(req);
    return this.pilot.exportAnonymizedDataset();
  }
}
