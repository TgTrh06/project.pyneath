import { revokeDecisionSchema, contextualCommandSchema } from '@pyneath/contracts';
import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { memoryStorage } from 'multer';
import {
  bundleStatusSchema,
  checkerDecisionSchema,
  createClarificationMessageSchema,
  createClarificationThreadSchema,
  createGrnSchema,
  createMstWatchlistEntrySchema,
  createPurchaseOrderSchema,
  createVendorBankAccountSchema,
  createVendorSchema,
  idSchema,
  makerProposeSchema,
  ocrFieldEditSchema,
  reviewCommandSchema,
  exceptionEvidenceSchema,
  type ReconciliationSseEvent,
  upsertTolerancePolicySchema,
} from '@pyneath/contracts';
import { body, principal } from '../../../platform/http/request';
import {
  RECONCILIATION_EVENTS,
  type ReconciliationEventsPort,
} from '../application/reconciliation.ports';
import { ReconciliationService } from '../application/reconciliation.service';
import { MAX_UPLOAD_FILES, MAX_UPLOAD_FILE_BYTES } from '../domain/reconciliation';
import { inferMimeTypeFromExtension } from '../domain/zip-rules';

function parseUuidParam(raw: string): string {
  const result = idSchema.safeParse(raw);
  if (!result.success) throw new BadRequestException();
  return result.data;
}

function optionalUuidField(raw: unknown): string | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const result = idSchema.safeParse(raw);
  if (!result.success) throw new BadRequestException();
  return result.data;
}

@Controller('api/v1/reconciliation')
export class ReconciliationController {
  constructor(
    private readonly reconciliation: ReconciliationService,
    @Inject(RECONCILIATION_EVENTS) private readonly events: ReconciliationEventsPort,
  ) {}

  // --- Master Data CRUD ---

  @Get('vendors')
  async listVendors(@Req() req: Request) {
    const vendors = await this.reconciliation.listVendors(principal(req));
    return {
      vendors: vendors.map(v => ({ ...v, createdAt: v.createdAt.toISOString() })),
    };
  }

  @Post('vendors')
  async createVendor(@Req() req: Request) {
    const vendor = await this.reconciliation.createVendor(
      principal(req),
      body(createVendorSchema, req),
    );
    return { vendor: { ...vendor, createdAt: vendor.createdAt.toISOString() } };
  }

  @Get('vendors/:vendorId/bank-accounts')
  async listVendorBankAccounts(@Req() req: Request, @Param('vendorId') vendorId: string) {
    const bankAccounts = await this.reconciliation.listVendorBankAccounts(
      principal(req),
      parseUuidParam(vendorId),
    );
    return {
      bankAccounts: bankAccounts.map(acc => ({
        ...acc,
        verifiedAt: acc.verifiedAt ? acc.verifiedAt.toISOString() : null,
        createdAt: acc.createdAt.toISOString(),
      })),
    };
  }

  @Post('vendors/:vendorId/bank-accounts')
  async createVendorBankAccount(@Req() req: Request, @Param('vendorId') vendorId: string) {
    const bankAccount = await this.reconciliation.createVendorBankAccount(
      principal(req),
      parseUuidParam(vendorId),
      body(createVendorBankAccountSchema, req),
    );
    return {
      bankAccount: {
        ...bankAccount,
        verifiedAt: bankAccount.verifiedAt ? bankAccount.verifiedAt.toISOString() : null,
        createdAt: bankAccount.createdAt.toISOString(),
      },
    };
  }

  @Get('mst-watchlist')
  async listMstWatchlist(@Req() req: Request) {
    const entries = await this.reconciliation.listMstWatchlist(principal(req));
    return {
      entries: entries.map(entry => ({ ...entry, createdAt: entry.createdAt.toISOString() })),
    };
  }

  @Post('mst-watchlist')
  async createMstWatchlistEntry(@Req() req: Request) {
    const entry = await this.reconciliation.createMstWatchlistEntry(
      principal(req),
      body(createMstWatchlistEntrySchema, req),
    );
    return { entry: { ...entry, createdAt: entry.createdAt.toISOString() } };
  }

  @Delete('mst-watchlist/:id')
  @HttpCode(204)
  async deleteMstWatchlistEntry(@Req() req: Request, @Param('id') id: string) {
    await this.reconciliation.deleteMstWatchlistEntry(principal(req), parseUuidParam(id));
  }

  @Get('tolerance-policies')
  async listTolerancePolicies(@Req() req: Request) {
    const result = await this.reconciliation.listTolerancePolicies(principal(req));
    return {
      policies: result.policies.map(p => ({ ...p, updatedAt: p.updatedAt.toISOString() })),
      defaultPolicy: {
        ...result.defaultPolicy,
        updatedAt: result.defaultPolicy.updatedAt.toISOString(),
      },
    };
  }

  @Put('tolerance-policies')
  async putTolerancePolicy(@Req() req: Request) {
    const policy = await this.reconciliation.upsertTolerancePolicy(
      principal(req),
      body(upsertTolerancePolicySchema, req),
    );
    return { policy: { ...policy, updatedAt: policy.updatedAt.toISOString() } };
  }

  @Post('tolerance-policies')
  async postTolerancePolicy(@Req() req: Request) {
    const policy = await this.reconciliation.upsertTolerancePolicy(
      principal(req),
      body(upsertTolerancePolicySchema, req),
    );
    return { policy: { ...policy, updatedAt: policy.updatedAt.toISOString() } };
  }

  @Get('purchase-orders')
  async listPurchaseOrders(@Req() req: Request) {
    const purchaseOrders = await this.reconciliation.listPurchaseOrders(principal(req));
    return {
      purchaseOrders: purchaseOrders.map(po => ({
        ...po,
        issuedAt: po.issuedAt.toISOString(),
        createdAt: po.createdAt.toISOString(),
      })),
    };
  }

  @Post('purchase-orders')
  async createPurchaseOrder(@Req() req: Request) {
    const po = await this.reconciliation.createPurchaseOrder(
      principal(req),
      body(createPurchaseOrderSchema, req),
    );
    return {
      purchaseOrder: {
        ...po,
        issuedAt: po.issuedAt.toISOString(),
        createdAt: po.createdAt.toISOString(),
      },
    };
  }

  @Get('grns')
  async listGrns(@Req() req: Request) {
    const grns = await this.reconciliation.listGrns(principal(req));
    return {
      grns: grns.map(grn => ({
        ...grn,
        receivedAt: grn.receivedAt.toISOString(),
        createdAt: grn.createdAt.toISOString(),
      })),
    };
  }

  @Post('grns')
  async createGrn(@Req() req: Request) {
    const grn = await this.reconciliation.createGrn(principal(req), body(createGrnSchema, req));
    return {
      grn: {
        ...grn,
        receivedAt: grn.receivedAt.toISOString(),
        createdAt: grn.createdAt.toISOString(),
      },
    };
  }

  // --- Bundles & Documents ---

  @Post('bundles')
  @UseInterceptors(
    FilesInterceptor('files', MAX_UPLOAD_FILES, {
      storage: memoryStorage(),
      limits: {
        fileSize: MAX_UPLOAD_FILE_BYTES,
        files: MAX_UPLOAD_FILES,
      },
    }),
  )
  async createBundles(
    @Req() req: Request,
    @UploadedFiles() files: Array<{ originalname: string; mimetype: string; buffer: Buffer }> = [],
  ) {
    const rawBody = (req.body ?? {}) as Record<string, unknown>;
    const bundles = await this.reconciliation.createBundles(principal(req), {
      vendorId: optionalUuidField(rawBody.vendorId),
      purchaseOrderId: optionalUuidField(rawBody.purchaseOrderId),
      grnId: optionalUuidField(rawBody.grnId),
      parentBundleId: optionalUuidField(rawBody.parentBundleId),
      autoBundle: rawBody.autoBundle === true || rawBody.autoBundle === 'true',
      files,
    });
    return {
      bundle: bundles[0],
      bundles,
    };
  }

  @Get('bundles')
  async listBundles(
    @Req() req: Request,
    @Query('status') status?: string,
    @Query('vendorId') vendorId?: string,
  ) {
    const parsedStatus = status ? bundleStatusSchema.safeParse(status) : undefined;
    if (parsedStatus && !parsedStatus.success) throw new BadRequestException();
    const parsedVendorId = vendorId ? parseUuidParam(vendorId) : undefined;
    const bundles = await this.reconciliation.listBundles(principal(req), {
      status: parsedStatus?.data,
      vendorId: parsedVendorId,
    });
    return { bundles };
  }

  @Get('bundles/:id')
  async getBundleDetail(@Req() req: Request, @Param('id') id: string) {
    const bundle = await this.reconciliation.getBundleDetail(principal(req), parseUuidParam(id));
    return { bundle };
  }

  @Get('bundles/:id/stream')
  async streamBundle(@Req() req: Request, @Res() res: Response, @Param('id') id: string) {
    const bundleId = parseUuidParam(id);
    // Verify RBAC before flushing SSE headers
    const detail = await this.reconciliation.getBundleDetail(principal(req), bundleId);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (event: ReconciliationSseEvent) => {
      if (res.writableEnded) return;
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    };

    if (detail.matchResult) {
      for (const step of detail.matchResult.pipelineTrace) {
        writeEvent({
          type: 'stage',
          bundleId,
          stage: step.step,
          messageVi: step.detail,
          timestamp: step.timestamp,
        });
      }
      writeEvent({
        type: 'match_completed',
        bundleId,
        status: detail.status,
        overallStatus: detail.matchResult.overallStatus,
        riskLevel: detail.riskLevel,
      });
      writeEvent({
        type: 'done',
        bundleId,
        status: detail.status,
      });
      res.end();
      return;
    }

    const unsubscribe = this.events.subscribe(bundleId, event => {
      writeEvent(event);
      if (event.type === 'done' || event.type === 'error') {
        cleanup();
        if (!res.writableEnded) res.end();
      }
    });

    const keepalive = setInterval(() => {
      if (!res.writableEnded) res.write(': ping\n\n');
    }, 15000);

    const cleanup = () => {
      clearInterval(keepalive);
      unsubscribe();
    };

    req.on('close', cleanup);
  }

  @Get('documents/:docId/content')
  async getDocumentContent(@Req() req: Request, @Res() res: Response, @Param('docId') docId: string) {
    const file = await this.reconciliation.getDocumentContent(
      principal(req),
      parseUuidParam(docId),
    );
    const safeName = file.filename.replace(/["\r\n]/g, '_');
    const safeMimeType = /^(?:application\/(?:xml|pdf)|image\/(?:png|jpeg))$/i.test(file.mimeType)
      ? file.mimeType
      : inferMimeTypeFromExtension(file.filename);
    res.setHeader('Content-Type', safeMimeType);
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.content);
  }

  @Patch('bundles/:id/ocr-fields')
  async editOcrFields(@Req() req: Request, @Param('id') id: string) {
    const bundle = await this.reconciliation.editOcrFields(
      principal(req),
      parseUuidParam(id),
      body(ocrFieldEditSchema, req),
    );
    return { bundle };
  }

  @Post('bundles/:id/ocr-review')
  @HttpCode(200)
  async reviewOcr(@Req() req: Request, @Param('id') id: string) {
    return { bundle: await this.reconciliation.reviewOcrFields(principal(req), parseUuidParam(id), body(reviewCommandSchema, req)) };
  }

  @Post('bundles/:id/exception-evidence')
  @HttpCode(200)
  async verifyException(@Req() req: Request, @Param('id') id: string) {
    return { bundle: await this.reconciliation.verifyException(principal(req), parseUuidParam(id), body(exceptionEvidenceSchema, req)) };
  }

  @Post('bundles/:id/clarifications')
  async createClarificationThread(@Req() req: Request, @Param('id') id: string) {
    const thread = await this.reconciliation.createClarificationThread(
      principal(req),
      parseUuidParam(id),
      body(createClarificationThreadSchema, req),
    );
    return { thread };
  }

  @Post('clarifications/:threadId/messages')
  async postClarificationMessage(@Req() req: Request, @Param('threadId') threadId: string) {
    return this.reconciliation.postClarificationMessage(
      principal(req),
      parseUuidParam(threadId),
      body(createClarificationMessageSchema, req),
    );
  }

  @Post('bundles/:id/propose-approval')
  @HttpCode(200)
  async proposeApproval(@Req() req: Request, @Param('id') id: string) {
    const input = req.body && Object.keys(req.body).length > 0 ? body(makerProposeSchema, req) : {};
    const bundle = await this.reconciliation.proposeApproval(
      principal(req),
      parseUuidParam(id),
      input,
    );
    return { bundle };
  }

  @Get('bundles/:id/timeline')
  async bundleTimeline(@Req() req: Request, @Param('id') id: string) {
    const actor = principal(req), bundleId = parseUuidParam(id);
    const events = await this.reconciliation.listAuditEvents(actor);
    await this.reconciliation.getBundleDetail(actor, bundleId);
    return { events: events.filter(e => e.bundleId === bundleId).map(e => ({...e, createdAt:e.createdAt.toISOString()})) };
  }

  @Post('bundles/:id/revoke-decision')
  @HttpCode(200)
  async revokeDecision(@Req() req: Request, @Param('id') id: string) {
    return { bundle: await this.reconciliation.revokeDecision(principal(req), parseUuidParam(id), body(revokeDecisionSchema, req)) };
  }

  @Post('bundles/:id/contextual-actions')
  @HttpCode(200)
  async contextualAction(@Req() req: Request, @Param('id') id: string) {
    return { bundle: await this.reconciliation.contextualCommand(principal(req), parseUuidParam(id), body(contextualCommandSchema, req)) };
  }

  @Post('bundles/:id/decision')
  @HttpCode(200)
  async decideBundle(@Req() req: Request, @Param('id') id: string) {
    const bundle = await this.reconciliation.decideBundle(
      principal(req),
      parseUuidParam(id),
      body(checkerDecisionSchema, req),
    );
    return { bundle };
  }

  // --- Audit & Metrics ---

  @Get('audit-events')
  async listAuditEvents(@Req() req: Request) {
    const events = await this.reconciliation.listAuditEvents(principal(req));
    return {
      events: events.map(event => ({
        ...event,
        createdAt: event.createdAt.toISOString(),
      })),
    };
  }

  @Post('audit-events/verify')
  @HttpCode(200)
  async verifyAuditEvents(@Req() req: Request) {
    const result = await this.reconciliation.verifyAuditChain(principal(req));
    return { result };
  }

  @Get('audit-events/export')
  async exportAuditEvents(
    @Req() req: Request,
    @Res() res: Response,
    @Query('format') format: string = 'json',
  ) {
    const normalizedFormat = format === 'csv' ? 'csv' : format === 'json' ? 'json' : null;
    if (!normalizedFormat) throw new BadRequestException();
    const exported = await this.reconciliation.exportAuditEvents(principal(req), normalizedFormat);
    res.setHeader('Content-Type', exported.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
    res.send(exported.content);
  }

  @Get('metrics')
  async getMetrics(@Req() req: Request) {
    const metrics = await this.reconciliation.getMetrics(principal(req));
    return { metrics };
  }
}
