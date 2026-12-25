import { Controller, Get, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Public } from '../../../platform/security/public.decorator';
import { DemoService } from '../application/demo.service';

@Controller('api/v1/demo')
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  @Public()
  @Get('config')
  getConfig() {
    return this.demo.getConfig();
  }

  @Public()
  @Post('sandbox')
  @HttpCode(201)
  async createSandbox(@Req() req: Request) {
    return this.demo.createSandboxOrganization(req.ip ?? 'unknown');
  }

  @Public()
  @Get('samples')
  async listSamples() {
    const samples = await this.demo.listSamples();
    return { samples };
  }

  @Public()
  @Get('samples/:sampleId/download')
  async downloadSample(@Param('sampleId') sampleId: string, @Res() res: Response) {
    const file = await this.demo.downloadSample(sampleId);
    const safeName = file.filename.replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.content);
  }

  @Public()
  @Post('samples/:sampleId/evaluate')
  @HttpCode(200)
  async evaluateSample(@Param('sampleId') sampleId: string, @Req() req: Request) {
    return this.demo.evaluateSample(sampleId, req.ip ?? 'unknown');
  }
}
