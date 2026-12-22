import { Controller, Get, Inject, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { API_CONFIG, type ApiConfig } from '../../../platform/config/api-config';
import { sessionTokenFromCookie } from '../../../platform/http/session-cookie';
import { Public } from '../../../platform/security/public.decorator';
import { IDENTITY_ACCESS, type IdentityAccess } from '../../identity/public-api';
import { ShowcaseService } from '../application/showcase.service';

@Controller('api/v1/showcase')
export class ShowcaseController {
  constructor(
    private readonly showcase: ShowcaseService,
    @Inject(IDENTITY_ACCESS) private readonly identityAccess: IdentityAccess,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  @Public()
  @Get('scenarios')
  async listScenarios(@Req() req: Request) {
    this.showcase.enforceRateLimit(req.ip ?? 'unknown');
    const scenarios = await this.showcase.getScenarios();
    return { scenarios };
  }

  @Public()
  @Get('scenarios/:id/download/:filename')
  async downloadScenarioFile(
    @Req() req: Request,
    @Res() res: Response,
    @Param('id') id: string,
    @Param('filename') filename: string,
  ) {
    this.showcase.enforceRateLimit(req.ip ?? 'unknown');
    const file = await this.showcase.downloadScenarioFile(id, filename);
    const safeName = file.filename.replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.content);
  }

  @Public()
  @Post('evaluation-org')
  async createEvaluationOrg(@Req() req: Request) {
    this.showcase.enforceRateLimit(req.ip ?? 'unknown');
    await this.identityAccess.csrf(
      sessionTokenFromCookie(req.headers.cookie),
      req.get('X-XSRF-TOKEN'),
      req.get('origin') === this.config.API_WEB_ORIGIN,
    );
    return this.showcase.createEvaluationOrg();
  }
}
