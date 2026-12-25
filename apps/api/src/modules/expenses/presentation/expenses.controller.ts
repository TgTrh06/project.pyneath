import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { memoryStorage } from 'multer';
import {
  batchExpenseActionSchema,
  cancelExpenseSchema,
  confirmExpenseUploadSchema,
  createExpenseCommentSchema,
  createExpenseSchema,
  editExpenseInvoiceFieldsSchema,
  expenseDecisionSchema,
  expenseStatusSchema,
  idSchema,
  presignExpenseUploadSchema,
  proposeExpenseSchema,
  reopenExpenseSchema,
  requestReuploadSchema,
  updateExpenseSchema,
} from '@verune/contracts';
import { body, principal } from '../../../platform/http/request';
import { ExpensesService } from '../application/expenses.service';
import { safeDownloadMimeType } from '../domain/expenses';

function uuid(raw: string): string {
  const res = idSchema.safeParse(raw);
  if (!res.success) throw new BadRequestException();
  return res.data;
}

@Controller('api/v1/expenses')
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get('dashboard')
  async dashboard(@Req() req: Request) {
    return this.expenses.getDashboardSummary(principal(req));
  }

  @Get('sidebar-counts')
  async sidebarCounts(@Req() req: Request) {
    return this.expenses.getSidebarCounts(principal(req));
  }

  @Get('fraud-alerts')
  async fraudAlerts(@Req() req: Request) {
    return this.expenses.listFraudAlerts(principal(req));
  }

  @Get('reports/summary')
  async reportsSummary(
    @Req() req: Request,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.expenses.getReportsSummary(principal(req), { from, to });
  }

  @Get('reports/export')
  async reportsExport(
    @Req() req: Request,
    @Res() res: Response,
    @Query('format') formatRaw?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    if (formatRaw === 'xlsx') {
      const workbook = await this.expenses.exportReportsXlsx(principal(req), { from, to });
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', 'attachment; filename="verune-bao-cao-tt80-misa.xlsx"');
      res.send(workbook);
      return;
    }
    const format =
      formatRaw === 'vendor_csv'
        ? 'vendor_csv'
        : formatRaw === 'misa_csv'
          ? 'misa_csv'
          : 'vat_csv';
    const csv = await this.expenses.exportReportsCsv(principal(req), format, { from, to });
    const filename =
      format === 'vendor_csv'
        ? 'verune-bao-cao-nha-cung-cap.csv'
        : format === 'misa_csv'
          ? 'verune-chung-tu-mua-hang-misa.csv'
          : 'verune-bang-ke-hoa-don-gtgt.csv';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }

  @Get('vendor/portal')
  async vendorPortal(@Req() req: Request) {
    return this.expenses.getVendorPortal(principal(req));
  }

  @Get('vendor/statements/export')
  async vendorStatementsExport(@Req() req: Request, @Res() res: Response) {
    const csv = await this.expenses.exportVendorStatementsCsv(principal(req));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="verune-doi-soat-cong-no-ncc.csv"');
    res.send(csv);
  }

  @Get('vendors')
  async listVendors(@Req() req: Request) {
    const vendors = await this.expenses.listVendors(principal(req));
    return { vendors };
  }

  @Post('parse-draft')
  @HttpCode(200)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 25 * 1024 * 1024, files: 1 },
    }),
  )
  async parseDraft(@Req() req: Request, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException();
    return this.expenses.parseExpenseDraft(principal(req), file);
  }

  @Post('batch-propose')
  @HttpCode(200)
  async batchPropose(@Req() req: Request) {
    return this.expenses.batchProposeExpenses(principal(req), body(batchExpenseActionSchema, req));
  }

  @Post('batch-approve')
  @HttpCode(200)
  async batchApprove(@Req() req: Request) {
    return this.expenses.batchApproveExpenses(principal(req), body(batchExpenseActionSchema, req));
  }

  @Get()
  async list(@Req() req: Request, @Query('status') statusRaw?: string) {
    const status = statusRaw ? expenseStatusSchema.safeParse(statusRaw).data : undefined;
    const expenses = await this.expenses.listExpenses(principal(req), status);
    return { expenses };
  }

  @Post()
  async create(@Req() req: Request) {
    const expense = await this.expenses.createExpense(principal(req), body(createExpenseSchema, req));
    return { expense };
  }

  @Get(':id')
  async detail(@Req() req: Request, @Param('id') id: string) {
    return this.expenses.getExpenseDetail(principal(req), uuid(id));
  }

  @Patch(':id')
  async update(@Req() req: Request, @Param('id') id: string) {
    const expense = await this.expenses.updateExpense(principal(req), uuid(id), body(updateExpenseSchema, req));
    return { expense };
  }

  @Post(':id/invoices/presign')
  async presign(@Req() req: Request, @Param('id') id: string) {
    return this.expenses.presignUpload(principal(req), uuid(id), body(presignExpenseUploadSchema, req));
  }

  @Post(':id/invoices/confirm')
  @HttpCode(202)
  async confirm(@Req() req: Request, @Param('id') id: string) {
    return this.expenses.confirmPresignedUpload(principal(req), uuid(id), body(confirmExpenseUploadSchema, req));
  }

  @Post(':id/invoices/upload')
  @HttpCode(202)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 25 * 1024 * 1024, files: 1 },
    }),
  )
  async upload(
    @Req() req: Request,
    @Param('id') id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException();
    return this.expenses.uploadMultipartInvoice(principal(req), uuid(id), file);
  }

  @Post(':id/invoices/precheck')
  @HttpCode(200)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 25 * 1024 * 1024, files: 1 },
    }),
  )
  async precheck(
    @Req() req: Request,
    @Param('id') id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException();
    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    return this.expenses.precheckInvoice(principal(req), uuid(id), {
      originalname: file.originalname,
      mimetype: file.mimetype,
      size: file.size,
      buffer: file.buffer,
      sha256,
    });
  }

  @Get(':id/invoices/:invoiceId/file')
  async download(
    @Req() req: Request,
    @Res() res: Response,
    @Param('id') id: string,
    @Param('invoiceId') invoiceId: string,
  ) {
    const file = await this.expenses.downloadInvoiceFile(principal(req), uuid(id), uuid(invoiceId));
    const safeName = file.filename.replace(/["\r\n]/g, '_');
    const { mimeType, inline } = safeDownloadMimeType(file.filename, file.mimeType);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
    );
    res.send(file.content);
  }

  @Patch(':id/invoices/:invoiceId/fields')
  async editFields(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('invoiceId') invoiceId: string,
  ) {
    return this.expenses.editInvoiceFields(
      principal(req),
      uuid(id),
      uuid(invoiceId),
      body(editExpenseInvoiceFieldsSchema, req),
    );
  }

  @Post(':id/jobs/:jobId/retry')
  @HttpCode(202)
  async retryJob(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('jobId') jobId: string,
  ) {
    const job = await this.expenses.retryJob(principal(req), uuid(id), uuid(jobId));
    return { job };
  }

  @Post(':id/propose')
  async propose(@Req() req: Request, @Param('id') id: string) {
    const parsed = proposeExpenseSchema.safeParse(req.body ?? {});
    const expense = await this.expenses.proposeExpense(
      principal(req),
      uuid(id),
      parsed.success ? parsed.data : undefined,
    );
    return { expense };
  }

  @Post(':id/request-reupload')
  async requestReupload(@Req() req: Request, @Param('id') id: string) {
    const expense = await this.expenses.requestReupload(
      principal(req),
      uuid(id),
      body(requestReuploadSchema, req),
    );
    return { expense };
  }

  @Post(':id/decision')
  async decide(@Req() req: Request, @Param('id') id: string) {
    const expense = await this.expenses.decideExpense(principal(req), uuid(id), body(expenseDecisionSchema, req));
    return { expense };
  }

  @Post(':id/reopen')
  async reopen(@Req() req: Request, @Param('id') id: string) {
    const expense = await this.expenses.reopenExpense(
      principal(req),
      uuid(id),
      body(reopenExpenseSchema, req),
    );
    return { expense };
  }

  @Post(':id/cancel')
  async cancel(@Req() req: Request, @Param('id') id: string) {
    const expense = await this.expenses.cancelExpense(
      principal(req),
      uuid(id),
      body(cancelExpenseSchema, req),
    );
    return { expense };
  }

  @Get(':id/comments')
  async listComments(@Req() req: Request, @Param('id') id: string) {
    const comments = await this.expenses.listComments(principal(req), uuid(id));
    return { comments };
  }

  @Post(':id/comments')
  async addComment(@Req() req: Request, @Param('id') id: string) {
    const comment = await this.expenses.addComment(
      principal(req),
      uuid(id),
      body(createExpenseCommentSchema, req),
    );
    return { comment };
  }
}
