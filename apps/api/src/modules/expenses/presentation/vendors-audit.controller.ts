import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  createVendorSchema,
  createWatchlistSchema,
  idSchema,
  updateVendorSchema,
} from '@verune/contracts';
import { body, principal } from '../../../platform/http/request';
import { ExpensesService } from '../application/expenses.service';

function uuid(raw: string): string {
  const res = idSchema.safeParse(raw);
  if (!res.success) throw new BadRequestException();
  return res.data;
}

@Controller('api/v1')
export class VendorsAuditController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get('vendors')
  async listVendors(@Req() req: Request) {
    const vendors = await this.expenses.listVendors(principal(req));
    return { vendors };
  }

  @Post('vendors')
  async createVendor(@Req() req: Request) {
    const vendor = await this.expenses.createVendor(principal(req), body(createVendorSchema, req));
    return { vendor };
  }

  @Patch('vendors/:id')
  async updateVendor(@Req() req: Request, @Param('id') id: string) {
    const vendor = await this.expenses.updateVendor(principal(req), uuid(id), body(updateVendorSchema, req));
    return { vendor };
  }

  @Get('watchlist')
  async listWatchlist(@Req() req: Request) {
    const entries = await this.expenses.listWatchlist(principal(req));
    return { entries };
  }

  @Post('watchlist')
  async createWatchlist(@Req() req: Request) {
    const entry = await this.expenses.createWatchlistEntry(principal(req), body(createWatchlistSchema, req));
    return { entry };
  }

  @Delete('watchlist/:id')
  @HttpCode(200)
  async deleteWatchlist(@Req() req: Request, @Param('id') id: string) {
    return this.expenses.deleteWatchlistEntry(principal(req), uuid(id));
  }

  @Get('audit-events')
  async listAudit(
    @Req() req: Request,
    @Query('limit') limitRaw?: string,
    @Query('offset') offsetRaw?: string,
  ) {
    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 100;
    const offset = offsetRaw ? Number.parseInt(offsetRaw, 10) : 0;
    return this.expenses.listAuditEventsPage(
      principal(req),
      Number.isFinite(limit) ? limit : 100,
      Number.isFinite(offset) ? offset : 0,
    );
  }

  @Post('audit-events/verify')
  @HttpCode(200)
  async verifyAudit(@Req() req: Request) {
    return this.expenses.verifyAuditChain(principal(req));
  }

  @Get('audit-events/export')
  async exportAudit(@Req() req: Request, @Res() res: Response, @Query('format') format?: string) {
    const actor = principal(req);
    if (format === 'json') {
      const events = await this.expenses.listAuditEvents(actor, 500);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="verune-audit-events.json"');
      res.send(JSON.stringify({ events }, null, 2));
      return;
    }
    const csv = await this.expenses.exportAuditCsv(actor);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="verune-audit-events.csv"');
    res.send(csv);
  }
}
