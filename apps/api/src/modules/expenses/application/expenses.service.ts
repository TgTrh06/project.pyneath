import {
  resolveFeatureFlags,
  type CreateExpenseInput,
  type ExpenseDecisionInput,
  type FeatureFlags,
  type FeatureFlagsOverride,
  type NotificationType,
  type OjtExtractedFields,
  type UpdateExpenseInput,
} from '@verune/contracts';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { DocumentStoragePort } from '../../reconciliation/public-api';
import {
  inferAllowedExpenseMimeType,
  inferExpenseDocType,
  mergeExtractedFields,
  toExpenseRecord,
  toInvoiceRecord,
  toJobRecord,
  toNotificationRecord,
  type ExpenseEntity,
  type ExpenseInvoiceEntity,
} from '../domain/expenses';
import type {
  AuditHookPort,
  ExpenseAgentPort,
  ExpensePresignPort,
  ExpensesPrincipal,
  ExpensesRepository,
  ExtractionQueuePort,
  FeatureFlagsPort,
  MailerPort,
  NotificationEventsPort,
} from './expenses.ports';

export class ExpensesService {
  private readonly retryBaseMs: number;

  constructor(
    private readonly repo: ExpensesRepository,
    private readonly storage: DocumentStoragePort,
    private readonly presigner: ExpensePresignPort,
    private readonly agent: ExpenseAgentPort,
    private readonly queue: ExtractionQueuePort,
    private readonly mailer: MailerPort,
    private readonly events: NotificationEventsPort,
    private readonly featureFlags: FeatureFlagsPort,
    private readonly auditHook?: AuditHookPort,
    options?: { retryBaseMs?: number },
  ) {
    this.retryBaseMs = options?.retryBaseMs ?? 250;
  }

  async getFeatures(actor: ExpensesPrincipal) {
    const mode = this.featureFlags.getEnvMode();
    const overrides = await this.featureFlags.readOverrides(actor.organizationId);
    return {
      mode,
      overrides,
      flags: resolveFeatureFlags(mode, overrides),
    };
  }

  async updateFeatures(actor: ExpensesPrincipal, input: FeatureFlagsOverride) {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const clean: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(input)) {
      if (typeof v === 'boolean') clean[k] = v;
    }
    const overrides = await this.featureFlags.updateOverrides(actor.organizationId, clean);
    const mode = this.featureFlags.getEnvMode();
    return {
      mode,
      overrides,
      flags: resolveFeatureFlags(mode, overrides),
    };
  }

  private async resolveFlags(organizationId: string): Promise<FeatureFlags> {
    const mode = this.featureFlags.getEnvMode();
    const overrides = await this.featureFlags.readOverrides(organizationId);
    return resolveFeatureFlags(mode, overrides);
  }

  private ensureCanAccessExpense(actor: ExpensesPrincipal, expense: ExpenseEntity) {
    if (expense.organizationId !== actor.organizationId) throw new BusinessError('NOT_FOUND');
    if (actor.role === 'vendor' && (!actor.vendorId || expense.vendorId !== actor.vendorId)) {
      throw new BusinessError('FORBIDDEN');
    }
  }

  private async maybeAudit(
    actor: { id: string; role: string; organizationId: string },
    action: string,
    expenseId: string,
    payload: Record<string, unknown>,
  ) {
    if (!this.auditHook) return;
    const flags = await this.resolveFlags(actor.organizationId);
    if (!flags.auditHashChain) return;
    try {
      await this.auditHook.appendExpenseAudit({
        organizationId: actor.organizationId,
        actorId: actor.id,
        actorRole: actor.role,
        action,
        expenseId,
        payload,
      });
    } catch {
      // Optional audit hook must not break core expense flow.
    }
  }

  private async notifyUser(input: {
    organizationId: string;
    recipientUserId: string;
    recipientEmail: string;
    type: NotificationType;
    title: string;
    body: string;
    linkPath: string;
    metadata?: Record<string, unknown>;
  }) {
    const notification = await this.repo.createNotification({
      organizationId: input.organizationId,
      recipientUserId: input.recipientUserId,
      type: input.type,
      title: input.title,
      body: input.body,
      linkPath: input.linkPath,
      metadata: input.metadata,
      emailStatus: 'pending',
    });
    this.events.publish(input.recipientUserId, notification);

    // Send email asynchronously without blocking caller (Mailpit/Resend/SendGrid).
    void this.mailer
      .send({ to: input.recipientEmail, subject: `[Verune] ${input.title}`, text: input.body })
      .then(result => this.repo.updateNotificationEmailStatus(notification.id, result.status, result.error ?? null))
      .catch(() => this.repo.updateNotificationEmailStatus(notification.id, 'failed', 'Email dispatch error'));
  }

  async listVendors(actor: ExpensesPrincipal) {
    if (actor.role === 'vendor') {
      if (!actor.vendorId) return [];
      const v = await this.repo.getVendor(actor.organizationId, actor.vendorId);
      return v ? [v] : [];
    }
    return this.repo.listVendors(actor.organizationId);
  }

  async listExpenses(actor: ExpensesPrincipal, statusFilter?: ExpenseEntity['status']) {
    const filter =
      actor.role === 'vendor'
        ? { vendorId: actor.vendorId ?? '00000000-0000-0000-0000-000000000000', status: statusFilter }
        : { status: statusFilter };
    const rows = await this.repo.listExpenses(actor.organizationId, filter);
    return rows.map(toExpenseRecord);
  }

  async getExpenseDetail(actor: ExpensesPrincipal, expenseId: string) {
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    this.ensureCanAccessExpense(actor, expense);
    const [invoices, jobs] = await Promise.all([
      this.repo.listInvoices(actor.organizationId, expenseId),
      this.repo.listJobs(actor.organizationId, expenseId),
    ]);
    const activeInvoice =
      invoices.find(i => i.id === expense.activeInvoiceId) ?? invoices.find(i => i.isActive) ?? null;
    return {
      expense: toExpenseRecord(expense),
      activeInvoice: activeInvoice ? toInvoiceRecord(activeInvoice) : null,
      invoices: invoices.map(toInvoiceRecord),
      jobs: jobs.map(toJobRecord),
    };
  }

  async createExpense(actor: ExpensesPrincipal, input: CreateExpenseInput) {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const vendor = await this.repo.getVendor(actor.organizationId, input.vendorId);
    if (!vendor) throw new BusinessError('NOT_FOUND');
    const expectedTotalVnd = input.expectedTotalVnd ?? input.expectedSubtotalVnd + input.expectedVatVnd;
    const explicitCode = input.code?.trim();
    const isUniqueError = (err: unknown): boolean => {
      if (!err || typeof err !== 'object') return false;
      const rec = err as { code?: unknown; cause?: { code?: unknown } };
      return rec.code === '23505' || rec.cause?.code === '23505';
    };
    let expense: ExpenseEntity | undefined;
    const maxAttempts = explicitCode ? 1 : 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const code = explicitCode || `EXP-${new Date().getUTCFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      try {
        expense = await this.repo.createExpense({
          organizationId: actor.organizationId,
          vendorId: input.vendorId,
          code,
          title: input.title,
          description: input.description ?? '',
          currency: input.currency ?? 'VND',
          expectedSubtotalVnd: input.expectedSubtotalVnd,
          expectedVatVnd: input.expectedVatVnd,
          expectedTotalVnd,
          dueDate: input.dueDate ?? null,
          createdBy: actor.id,
        });
        break;
      } catch (err) {
        if (!isUniqueError(err)) throw err;
        if (explicitCode || attempt === maxAttempts) {
          throw new BusinessError('STATE_CONFLICT');
        }
      }
    }
    if (!expense) throw new BusinessError('STATE_CONFLICT');

    await this.maybeAudit(actor, 'expense.created', expense.id, {
      code: expense.code,
      vendorId: expense.vendorId,
      expectedTotalVnd: expense.expectedTotalVnd,
    });

    const vendorUsers = await this.repo.listRecipientsByVendor(actor.organizationId, vendor.id);
    for (const user of vendorUsers) {
      await this.notifyUser({
        organizationId: actor.organizationId,
        recipientUserId: user.id,
        recipientEmail: user.email,
        type: 'EXPENSE_ASSIGNED',
        title: `Khoản chi phí mới: ${expense.code}`,
        body: `Bạn được giao khoản chi phí "${expense.title}" (dự kiến ${expense.expectedTotalVnd.toLocaleString('vi-VN')} ${expense.currency}). Vui lòng tải hóa đơn lên hệ thống.`,
        linkPath: `#vendor/expenses/${expense.id}`,
        metadata: { expenseId: expense.id, code: expense.code },
      });
    }

    return toExpenseRecord(expense);
  }

  async updateExpense(actor: ExpensesPrincipal, expenseId: string, input: UpdateExpenseInput) {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    if (expense.status === 'approved') throw new BusinessError('STATE_CONFLICT');

    const subtotal = input.expectedSubtotalVnd ?? expense.expectedSubtotalVnd;
    const vat = input.expectedVatVnd ?? expense.expectedVatVnd;
    const total = input.expectedTotalVnd ?? (input.expectedSubtotalVnd !== undefined || input.expectedVatVnd !== undefined ? subtotal + vat : expense.expectedTotalVnd);

    const updated = await this.repo.updateExpense(actor.organizationId, expenseId, {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
      expectedSubtotalVnd: subtotal,
      expectedVatVnd: vat,
      expectedTotalVnd: total,
    });
    if (!updated) throw new BusinessError('NOT_FOUND');
    await this.maybeAudit(actor, 'expense.updated', expense.id, { expectedTotalVnd: updated.expectedTotalVnd });
    return toExpenseRecord(updated);
  }

  async presignUpload(
    actor: ExpensesPrincipal,
    expenseId: string,
    input: { filename: string; mimeType: string; byteSize: number },
  ) {
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    this.ensureCanAccessExpense(actor, expense);
    if (expense.status === 'approved') throw new BusinessError('STATE_CONFLICT');
    const mimeType = inferAllowedExpenseMimeType(input.filename, input.mimeType);
    if (!mimeType) {
      throw new BusinessError('VALIDATION_FAILED');
    }
    const cleanName = input.filename.replace(/[^A-Za-z0-9._-]/g, '_') || 'invoice.bin';
    const storageKey = `${actor.organizationId}/expense-${expenseId}/${Date.now()}-${cleanName}`;
    const presigned = this.presigner.presignPut({ storageKey, mimeType, expiresSec: 600 });
    if (!presigned) {
      return {
        mode: 'multipart_fallback' as const,
        storageKey,
        uploadUrl: null,
        method: 'POST' as const,
        expiresInSec: 0,
      };
    }
    return {
      mode: 'presigned_put' as const,
      storageKey,
      uploadUrl: presigned.uploadUrl,
      method: 'PUT' as const,
      expiresInSec: presigned.expiresInSec,
    };
  }

  async confirmPresignedUpload(
    actor: ExpensesPrincipal,
    expenseId: string,
    input: { storageKey: string; filename: string; mimeType: string; byteSize: number; sha256?: string },
  ) {
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    this.ensureCanAccessExpense(actor, expense);
    if (expense.status === 'approved') throw new BusinessError('STATE_CONFLICT');
    if (!input.storageKey.startsWith(`${actor.organizationId}/expense-${expenseId}/`)) {
      throw new BusinessError('FORBIDDEN');
    }
    const mimeType = inferAllowedExpenseMimeType(input.filename, input.mimeType);
    if (!mimeType) {
      throw new BusinessError('VALIDATION_FAILED');
    }
    const normalizedSha256 = (input.sha256 ?? '').trim().toLowerCase();
    if (normalizedSha256 && !/^[a-f0-9]{64}$/.test(normalizedSha256)) {
      throw new BusinessError('VALIDATION_FAILED');
    }

    const invoice = await this.repo.createInvoiceVersion({
      organizationId: actor.organizationId,
      expenseId,
      filename: input.filename,
      mimeType,
      byteSize: input.byteSize,
      sha256: normalizedSha256,
      storageKey: input.storageKey,
      storageBackend: 's3',
      submittedBy: actor.id,
    });

    const job = await this.enqueueExtraction(actor, expense, invoice);
    return {
      invoice: toInvoiceRecord(invoice),
      job: toJobRecord(job),
    };
  }

  async uploadMultipartInvoice(
    actor: ExpensesPrincipal,
    expenseId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ) {
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    this.ensureCanAccessExpense(actor, expense);
    if (expense.status === 'approved') throw new BusinessError('STATE_CONFLICT');
    const mimeType = inferAllowedExpenseMimeType(file.originalname, file.mimetype);
    if (!mimeType) {
      throw new BusinessError('VALIDATION_FAILED');
    }

    const stored = await this.storage.putObject({
      organizationId: actor.organizationId,
      bundleId: `expense-${expenseId}`,
      filename: file.originalname,
      mimeType,
      content: file.buffer,
    });

    const invoice = await this.repo.createInvoiceVersion({
      organizationId: actor.organizationId,
      expenseId,
      filename: file.originalname,
      mimeType,
      byteSize: stored.byteSize,
      sha256: stored.sha256,
      storageKey: stored.storageKey,
      storageBackend: stored.storageBackend,
      submittedBy: actor.id,
    });

    const job = await this.enqueueExtraction(actor, expense, invoice);
    return {
      invoice: toInvoiceRecord(invoice),
      job: toJobRecord(job),
    };
  }

  private async enqueueExtraction(
    actor: ExpensesPrincipal,
    expense: ExpenseEntity,
    invoice: ExpenseInvoiceEntity,
  ) {
    await this.repo.updateExpense(actor.organizationId, expense.id, {
      activeInvoiceId: invoice.id,
      status: 'processing',
    });
    const job = await this.repo.createJob({
      organizationId: actor.organizationId,
      expenseId: expense.id,
      invoiceId: invoice.id,
      maxAttempts: 3,
    });
    const queueJobId = await this.queue.enqueue({
      organizationId: actor.organizationId,
      expenseId: expense.id,
      invoiceId: invoice.id,
      jobId: job.id,
    });
    const updated = (await this.repo.updateJob(actor.organizationId, job.id, { queueJobId })) ?? job;
    await this.maybeAudit(actor, 'expense.invoice_uploaded', expense.id, {
      invoiceId: invoice.id,
      version: invoice.version,
      filename: invoice.filename,
    });
    return updated;
  }

  async processExtractionJob(payload: {
    organizationId: string;
    expenseId: string;
    invoiceId: string;
    jobId: string;
  }): Promise<void> {
    const { organizationId, expenseId, invoiceId, jobId } = payload;
    const expense = await this.repo.getExpense(organizationId, expenseId);
    const invoice = await this.repo.getInvoice(organizationId, expenseId, invoiceId);
    const job = await this.repo.getJob(organizationId, expenseId, jobId);
    if (!expense || !invoice || !job) return;

    const maxAttempts = job.maxAttempts || 3;
    let lastError = 'Unknown extraction error';

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      await this.repo.updateJob(organizationId, jobId, {
        status: attempt === 1 ? 'processing' : 'retrying',
        attempts: attempt,
        startedAt: job.startedAt ?? new Date(),
        lastError: attempt === 1 ? null : lastError,
      });

      try {
        const buffer = await this.storage.getObject(invoice.storageKey, invoice.storageBackend);
        const docType = inferExpenseDocType(invoice.filename, invoice.mimeType);
        const extracted = await this.agent.extract({
          filename: invoice.filename,
          mimeType: invoice.mimeType,
          docType,
          content: buffer,
        });

        const flags = await this.resolveFlags(organizationId);
        const [buyerTaxCode, watchlist, existing] = await Promise.all([
          this.repo.getOrganizationTaxCode(organizationId),
          flags.fraudShield ? this.repo.listWatchlistTaxCodes(organizationId) : Promise.resolve([]),
          flags.fraudShield
            ? this.repo.listExistingHashesAndKeys(organizationId, invoice.id)
            : Promise.resolve({ hashes: [], invoiceKeys: [] }),
        ]);

        const match = await this.agent.match({
          expected: {
            code: expense.code,
            expectedSubtotalVnd: expense.expectedSubtotalVnd,
            expectedVatVnd: expense.expectedVatVnd,
            expectedTotalVnd: expense.expectedTotalVnd,
            vendorTaxCode: expense.vendorTaxCode ?? '',
            buyerTaxCode,
            currency: expense.currency,
          },
          extracted: extracted.fields,
          runFraudShield: flags.fraudShield,
          sha256: invoice.sha256,
          existingDocHashes: existing.hashes,
          existingInvoiceKeys: existing.invoiceKeys,
          hasDigitalSignature: extracted.hasDigitalSignature,
          watchlistTaxCodes: watchlist,
        });

        await this.repo.updateInvoice(organizationId, invoice.id, {
          extractedFields: extracted.fields,
          extractionProvider: extracted.provider,
          matchStatus: match.matchStatus,
          mismatchReasons: match.mismatchReasons,
          fraudFindings: match.fraudFindings,
        });
        const latestExpense = await this.repo.getExpense(organizationId, expense.id);
        if (latestExpense && latestExpense.activeInvoiceId === invoice.id && latestExpense.status !== 'approved') {
          await this.repo.updateExpense(organizationId, expense.id, {
            status: match.matchStatus === 'matched' ? 'matched' : 'mismatch',
          });
        }
        await this.repo.updateJob(organizationId, jobId, {
          status: 'completed',
          lastError: null,
          finishedAt: new Date(),
        });

        const staff = await this.repo.listStaffRecipients(organizationId);
        for (const member of staff) {
          await this.notifyUser({
            organizationId,
            recipientUserId: member.id,
            recipientEmail: member.email,
            type: 'EXTRACTION_COMPLETED',
            title: `Trích xuất hoàn tất: ${expense.code} (${match.matchStatus === 'matched' ? 'Khớp' : 'Lệch'})`,
            body: `Hóa đơn ${invoice.filename} (v${invoice.version}) cho ${expense.code} đã trích xuất xong. Kết quả: ${
              match.matchStatus === 'matched'
                ? 'Khớp toàn bộ 8 trường.'
                : `Phát hiện ${match.mismatchReasons.length} điểm lệch.`
            }`,
            linkPath: `#expenses/${expense.id}`,
            metadata: { expenseId: expense.id, invoiceId: invoice.id, matchStatus: match.matchStatus },
          });
        }
        return;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        if (attempt < maxAttempts && this.retryBaseMs > 0) {
          await new Promise(resolve => setTimeout(resolve, this.retryBaseMs * attempt));
        }
      }
    }

    // All retries exhausted
    await this.repo.updateJob(organizationId, jobId, {
      status: 'failed',
      attempts: maxAttempts,
      lastError,
      finishedAt: new Date(),
    });
    const latestExpense = await this.repo.getExpense(organizationId, expense.id);
    if (latestExpense && latestExpense.activeInvoiceId === invoice.id && latestExpense.status !== 'approved') {
      await this.repo.updateExpense(organizationId, expense.id, { status: 'failed' });
    }

    const staff = await this.repo.listStaffRecipients(organizationId);
    for (const member of staff) {
      await this.notifyUser({
        organizationId,
        recipientUserId: member.id,
        recipientEmail: member.email,
        type: 'EXTRACTION_FAILED',
        title: `Lỗi trích xuất hóa đơn: ${expense.code}`,
        body: `Hóa đơn ${invoice.filename} (v${invoice.version}) thất bại sau ${maxAttempts} lần thử: ${lastError}`,
        linkPath: `#expenses/${expense.id}`,
        metadata: { expenseId: expense.id, invoiceId: invoice.id, jobId, error: lastError },
      });
    }
  }

  async retryJob(actor: ExpensesPrincipal, expenseId: string, jobId: string) {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    const job = await this.repo.getJob(actor.organizationId, expenseId, jobId);
    if (!expense || !job) throw new BusinessError('NOT_FOUND');

    const queueJobId = await this.queue.enqueue({
      organizationId: actor.organizationId,
      expenseId,
      invoiceId: job.invoiceId,
      jobId: job.id,
    });
    await this.repo.updateExpense(actor.organizationId, expenseId, { status: 'processing' });
    const updated = await this.repo.updateJob(actor.organizationId, jobId, {
      queueJobId,
      status: 'queued',
      lastError: null,
      finishedAt: null,
    });
    return updated ? toJobRecord(updated) : toJobRecord(job);
  }

  async editInvoiceFields(
    actor: ExpensesPrincipal,
    expenseId: string,
    invoiceId: string,
    edits: Partial<OjtExtractedFields>,
  ) {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    const invoice = await this.repo.getInvoice(actor.organizationId, expenseId, invoiceId);
    if (!expense || !invoice) throw new BusinessError('NOT_FOUND');
    if (expense.status === 'approved') throw new BusinessError('STATE_CONFLICT');
    if (!invoice.isActive || (expense.activeInvoiceId && expense.activeInvoiceId !== invoice.id)) {
      throw new BusinessError('STATE_CONFLICT');
    }

    const mergedEdited: Partial<OjtExtractedFields> = {
      ...(invoice.editedFields ?? {}),
      ...edits,
    };
    const effective = mergeExtractedFields(invoice.extractedFields, mergedEdited);
    const flags = await this.resolveFlags(actor.organizationId);
    const [buyerTaxCode, watchlist, existing] = await Promise.all([
      this.repo.getOrganizationTaxCode(actor.organizationId),
      flags.fraudShield ? this.repo.listWatchlistTaxCodes(actor.organizationId) : Promise.resolve([]),
      flags.fraudShield
        ? this.repo.listExistingHashesAndKeys(actor.organizationId, invoice.id)
        : Promise.resolve({ hashes: [], invoiceKeys: [] }),
    ]);

    const docType = inferExpenseDocType(invoice.filename, invoice.mimeType);
    const hasMissingSigFinding = invoice.fraudFindings.some(f => f.code === 'MISSING_DIGITAL_SIGNATURE');
    const hasDigitalSignature = hasMissingSigFinding ? false : docType === 'invoice_xml' ? true : null;

    const match = await this.agent.match({
      expected: {
        code: expense.code,
        expectedSubtotalVnd: expense.expectedSubtotalVnd,
        expectedVatVnd: expense.expectedVatVnd,
        expectedTotalVnd: expense.expectedTotalVnd,
        vendorTaxCode: expense.vendorTaxCode ?? '',
        buyerTaxCode,
        currency: expense.currency,
      },
      extracted: effective,
      runFraudShield: flags.fraudShield,
      sha256: invoice.sha256,
      existingDocHashes: existing.hashes,
      existingInvoiceKeys: existing.invoiceKeys,
      hasDigitalSignature,
      watchlistTaxCodes: watchlist,
    });

    const updatedInvoice = await this.repo.updateInvoice(actor.organizationId, invoice.id, {
      editedFields: mergedEdited,
      matchStatus: match.matchStatus,
      mismatchReasons: match.mismatchReasons,
      fraudFindings: match.fraudFindings,
    });
    const updatedExpense = await this.repo.updateExpense(actor.organizationId, expense.id, {
      status: match.matchStatus === 'matched' ? 'matched' : 'mismatch',
    });

    await this.maybeAudit(actor, 'expense.fields_edited', expense.id, {
      invoiceId: invoice.id,
      matchStatus: match.matchStatus,
      editedKeys: Object.keys(edits),
    });

    return {
      expense: updatedExpense ? toExpenseRecord(updatedExpense) : toExpenseRecord(expense),
      invoice: updatedInvoice ? toInvoiceRecord(updatedInvoice) : toInvoiceRecord(invoice),
    };
  }

  async proposeExpense(actor: ExpensesPrincipal, expenseId: string) {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    if (!['matched', 'mismatch', 'rejected'].includes(expense.status)) {
      throw new BusinessError('STATE_CONFLICT');
    }

    const updated = await this.repo.updateExpense(actor.organizationId, expenseId, {
      status: 'proposed',
      proposedBy: actor.id,
      proposedAt: new Date(),
    });
    if (!updated) throw new BusinessError('NOT_FOUND');
    await this.maybeAudit(actor, 'expense.proposed', expense.id, { code: expense.code });
    return toExpenseRecord(updated);
  }

  async decideExpense(actor: ExpensesPrincipal, expenseId: string, input: ExpenseDecisionInput) {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    const allowedStatuses =
      input.decision === 'approved'
        ? ['matched', 'mismatch', 'proposed']
        : ['matched', 'mismatch', 'proposed', 'failed'];
    if (!allowedStatuses.includes(expense.status)) {
      throw new BusinessError('STATE_CONFLICT');
    }

    const updated = await this.repo.updateExpense(actor.organizationId, expenseId, {
      status: input.decision,
      decidedBy: actor.id,
      decisionReason: input.reason || null,
      decidedAt: new Date(),
    });
    if (!updated) throw new BusinessError('NOT_FOUND');

    await this.maybeAudit(actor, `expense.${input.decision}`, expense.id, {
      code: expense.code,
      reason: input.reason,
    });

    const vendorUsers = await this.repo.listRecipientsByVendor(actor.organizationId, expense.vendorId);
    for (const user of vendorUsers) {
      await this.notifyUser({
        organizationId: actor.organizationId,
        recipientUserId: user.id,
        recipientEmail: user.email,
        type: 'EXPENSE_DECIDED',
        title: `Chi phí ${expense.code} đã được ${input.decision === 'approved' ? 'phê duyệt' : 'từ chối'}`,
        body:
          input.decision === 'approved'
            ? `Khoản chi phí "${expense.title}" (${expense.code}) đã được phê duyệt.`
            : `Khoản chi phí "${expense.title}" (${expense.code}) bị từ chối.${input.reason ? ` Lý do: ${input.reason}` : ''} Bạn có thể tải lại hóa đơn mới (v2).`,
        linkPath: `#vendor/expenses/${expense.id}`,
        metadata: { expenseId: expense.id, decision: input.decision, reason: input.reason },
      });
    }

    return toExpenseRecord(updated);
  }

  async downloadInvoiceFile(actor: ExpensesPrincipal, expenseId: string, invoiceId: string) {
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    const invoice = await this.repo.getInvoice(actor.organizationId, expenseId, invoiceId);
    if (!expense || !invoice) throw new BusinessError('NOT_FOUND');
    this.ensureCanAccessExpense(actor, expense);
    const content = await this.storage.getObject(invoice.storageKey, invoice.storageBackend);
    return {
      filename: invoice.filename,
      mimeType: invoice.mimeType,
      content,
    };
  }

  async listNotifications(actor: ExpensesPrincipal, limit = 50) {
    const [items, unreadCount] = await Promise.all([
      this.repo.listNotifications(actor.organizationId, actor.id, limit),
      this.repo.countUnreadNotifications(actor.organizationId, actor.id),
    ]);
    return {
      notifications: items.map(toNotificationRecord),
      unreadCount,
    };
  }

  async markNotificationRead(actor: ExpensesPrincipal, notificationId: string) {
    const ok = await this.repo.markNotificationRead(actor.organizationId, actor.id, notificationId);
    if (!ok) throw new BusinessError('NOT_FOUND');
    return { ok: true };
  }

  async markAllNotificationsRead(actor: ExpensesPrincipal) {
    const count = await this.repo.markAllNotificationsRead(actor.organizationId, actor.id);
    return { ok: true, count };
  }
}
