import { Controller, Get, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Public } from '../security/public.decorator';
import { buildOpenApiSpec, renderOpenApiHtml } from './openapi.spec';

@Controller('api')
export class OpenApiController {
  @Public()
  @Get('docs-json')
  specJson(@Req() req: Request) {
    const proto = req.get('x-forwarded-proto') ?? req.protocol ?? 'http';
    const host = req.get('host');
    return buildOpenApiSpec(host ? `${proto}://${host}` : '');
  }

  @Public()
  @Get('docs')
  docsHtml(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'",
    );
    res.send(renderOpenApiHtml('/api/docs-json'));
  }
}
