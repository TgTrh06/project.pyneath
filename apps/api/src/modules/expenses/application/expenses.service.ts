import type {
  ChainVerifyResult,
  CreateExpenseInput,
  CreateVendorInput,
  CreateWatchlistInput,
  DashboardSummary,
  ExpenseDecisionInput,
  InvoiceExtractedFields,
  NotificationType,
  UpdateExpenseInput,
  UpdateVendorInput,
} from '@verune/contracts';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { PasswordResetRequestedEvent } from '../../identity/public-api';
import {
  inferAllowedExpenseMimeType,
  inferExpenseDocType,
  mergeExtractedFields,
  toAuditEventRecord,
  toExpenseRecord,
  toInvoiceRecord,
  toJobRecord,
  toNotificationRecord,
  toVendorRecord,
  toWatchlistRecord,
  type ExpenseEntity,
  type ExpenseInvoiceEntity,
} from '../domain/expenses';
import { verifyAuditEventChain } from '../domain/hash-chain';
import type {
  DocumentStoragePort,
  ExpenseAgentPort,
  ExpensesPrincipal,
  ExpensesRepository,
  ExtractionQueuePort,
  MailerPort,
  NotificationEventsPort,
} from './expenses.ports';

function isUniqueError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { code?: unknown; cause?: { code?: unknown } };
  return rec.code === '23505' || rec.cause?.code === '23505';
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export class ExpensesService {
  private readonly retryBaseMs: number;

  constructor(
    private readonly repo: ExpensesRepository,
    private readonly storage: DocumentStoragePort,
    private readonly agent: ExpenseAgentPort,
    private readonly queue: ExtractionQueuePort,
    private readonly mailer: MailerPort,
    private readonly events: NotificationEventsPort,
    options?: { retryBaseMs?: number },
  ) {
    this.retryBaseMs = options?.retryBaseMs ?? 250;
  }

  private ensureCanAccessExpense(actor: ExpensesPrincipal, expense: ExpenseEntity) {
    if (expense.organizationId !== actor.organizationId) throw new BusinessError('NOT_FOUND');
    if (actor.role === 'vendor' && (!actor.vendorId || expense.vendorId !== actor.vendorId)) {
      throw new BusinessError('FORBIDDEN');
    }
  }

  private async recordAudit(
    actor: { id: string | null; role: string; organizationId: string },
    action: string,
    targetType: string,
    targetId: string,
    payload: Record<string, unknown>,
  ) {
    await this.repo.appendAuditEvent({
      organizationId: actor.organizationId,
      actorId: actor.id,
      actorRole: actor.role,
      action,
      targetType,
      targetId,
      payload,
    });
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

    void this.mailer
      .send({ to: input.recipientEmail, subject: `[Verune] ${input.title}`, text: input.body })
      .then(result => this.repo.updateNotificationEmailStatus(notification.id, result.status, result.error ?? null))
      .catch(() => this.repo.updateNotificationEmailStatus(notification.id, 'failed', 'Email dispatch error'));
  }

  async notifyAdminsPasswordResetRequested(event: PasswordResetRequestedEvent): Promise<void> {
    try {
      const staff = await this.repo.listStaffRecipients(event.organizationId);
      const admins = staff.filter(member => member.role === 'admin');
      const roleLabel =
        event.role === 'admin' ? 'Quản trị viên' : event.role === 'accountant' ? 'Kế toán' : 'Nhà cung cấp';

      for (const admin of admins) {
        const notification = await this.repo.createNotification({
          organizationId: event.organizationId,
          recipientUserId: admin.id,
          type: 'PASSWORD_RESET_REQUESTED',
          title: `Yêu cầu đặt lại mật khẩu: ${event.fullName}`,
          body: `${event.fullName} (${event.email} · ${roleLabel}) vừa yêu cầu mã xác nhận 6 số. Nếu chưa cấu hình email hoặc người dùng cần hỗ trợ gấp, Quản trị viên có thể cấp mật khẩu mới ngay tại trang Nhân sự.`,
          linkPath: '#users',
          metadata: {
            priority: 'important',
            important: true,
            badgeLabel: 'Quan trọng · Bảo mật',
            actionLabel: 'Mở Nhân sự',
            targetUserId: event.userId,
            targetEmail: event.email,
            targetRole: event.role,
          },
          emailStatus: admin.id === event.userId ? 'skipped' : 'pending',
        });
        this.events.publish(admin.id, notification);

        if (admin.id !== event.userId) {
          void this.mailer
            .send({
              to: admin.email,
              subject: `[Verune] ${notification.title}`,
              text: notification.body,
            })
            .then(result => this.repo.updateNotificationEmailStatus(notification.id, result.status, result.error ?? null))
            .catch(() => this.repo.updateNotificationEmailStatus(notification.id, 'failed', 'Email dispatch error'));
        }
      }
    } catch {
      // Never block public forgot-password response on secondary admin notification failure.
    }
  }

  // ---- Dashboard ----

  async getDashboardSummary(actor: ExpensesPrincipal): Promise<DashboardSummary> {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const [allExpenses, fraudInvoices] = await Promise.all([
      this.repo.listExpenses(actor.organizationId),
      this.repo.listActiveInvoicesWithFraud(actor.organizationId),
    ]);

    const statusCounts: Record<string, number> = {
      assigned: 0,
      processing: 0,
      matched: 0,
      mismatch: 0,
      proposed: 0,
      approved: 0,
      rejected: 0,
      failed: 0,
    };

    let totalExpectedVnd = 0;
    const dayCounts = new Map<string, number>();
    for (const exp of allExpenses) {
      statusCounts[exp.status] = (statusCounts[exp.status] ?? 0) + 1;
      totalExpectedVnd += exp.expectedTotalVnd;
      const dayKey = exp.updatedAt.toISOString().slice(0, 10);
      dayCounts.set(dayKey, (dayCounts.get(dayKey) ?? 0) + 1);
    }

    const totalExpenses = allExpenses.length;
    const pendingReview = (statusCounts.proposed ?? 0) + (statusCounts.mismatch ?? 0) + (statusCounts.matched ?? 0);
    const approvedCount = statusCounts.approved ?? 0;
    const evaluatedCount = (statusCounts.matched ?? 0) + (statusCounts.mismatch ?? 0) + (statusCounts.proposed ?? 0) + approvedCount + (statusCounts.rejected ?? 0);
    const cleanCount = (statusCounts.matched ?? 0) + (statusCounts.proposed ?? 0) + approvedCount;
    const matchedRatePct = evaluatedCount > 0 ? Math.round((cleanCount / evaluatedCount) * 100) : 0;

    // 84-day (12-week) activity calendar for Mainline overview heatmap
    const today = new Date();
    const activityDays: Array<{ date: string; count: number }> = [];
    for (let i = 83; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
      const key = d.toISOString().slice(0, 10);
      activityDays.push({ date: key, count: dayCounts.get(key) ?? 0 });
    }

    const actionableStatuses = new Set(['proposed', 'mismatch', 'matched', 'failed']);
    const actionableExpenses = allExpenses
      .filter(e => actionableStatuses.has(e.status))
      .slice(0, 8)
      .map(toExpenseRecord);

    return {
      totalExpenses,
      pendingReview,
      approvedCount,
      matchedRatePct,
      fraudAlertCount: fraudInvoices.length,
      totalExpectedVnd,
      statusCounts,
      activityDays,
      actionableExpenses,
    };
  }

  // ---- Vendors & Watchlist ----

  async listVendors(actor: ExpensesPrincipal) {
    if (actor.role === 'vendor') {
      if (!actor.vendorId) return [];
      const v = await this.repo.getVendor(actor.organizationId, actor.vendorId);
      return v ? [toVendorRecord(v)] : [];
    }
    const rows = await this.repo.listVendors(actor.organizationId);
    return rows.map(toVendorRecord);
  }

  async createVendor(actor: ExpensesPrincipal, input: CreateVendorInput) {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const code = input.code?.trim() || `NCC-${Math.floor(1000 + Math.random() * 9000)}`;
    try {
      const created = await this.repo.createVendor({
        organizationId: actor.organizationId,
        code,
        name: input.name.trim(),
        taxCode: input.taxCode.trim(),
        email: input.email.trim().toLowerCase(),
      });
      await this.recordAudit(actor, 'vendor.created', 'vendor', created.id, {
        code: created.code,
        taxCode: created.taxCode,
      });
      return toVendorRecord(created);
    } catch (err) {
      if (isUniqueError(err)) throw new BusinessError('STATE_CONFLICT');
      throw err;
    }
  }

  async updateVendor(actor: ExpensesPrincipal, vendorId: string, input: UpdateVendorInput) {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    try {
      const updated = await this.repo.updateVendor(actor.organizationId, vendorId, {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.taxCode !== undefined ? { taxCode: input.taxCode.trim() } : {}),
        ...(input.email !== undefined ? { email: input.email.trim().toLowerCase() } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      });
      if (!updated) throw new BusinessError('NOT_FOUND');
      await this.recordAudit(actor, 'vendor.updated', 'vendor', updated.id, {
        status: updated.status,
        taxCode: updated.taxCode,
      });
      return toVendorRecord(updated);
    } catch (err) {
      if (isUniqueError(err)) throw new BusinessError('STATE_CONFLICT');
      throw err;
    }
  }

  async listWatchlist(actor: ExpensesPrincipal) {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const rows = await this.repo.listWatchlist(actor.organizationId);
    return rows.map(toWatchlistRecord);
  }

  async createWatchlistEntry(actor: ExpensesPrincipal, input: CreateWatchlistInput) {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    try {
      const created = await this.repo.createWatchlistEntry({
        organizationId: actor.organizationId,
        taxCode: input.taxCode.trim(),
        companyName: input.companyName.trim(),
        riskLevel: input.riskLevel,
        reason: input.reason.trim(),
        createdBy: actor.id,
      });
      await this.recordAudit(actor, 'watchlist.added', 'watchlist', created.id, {
        taxCode: created.taxCode,
        riskLevel: created.riskLevel,
      });
      return toWatchlistRecord(created);
    } catch (err) {
      if (isUniqueError(err)) throw new BusinessError('STATE_CONFLICT');
      throw err;
    }
  }

  async deleteWatchlistEntry(actor: ExpensesPrincipal, entryId: string) {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const ok = await this.repo.deleteWatchlistEntry(actor.organizationId, entryId);
    if (!ok) throw new BusinessError('NOT_FOUND');
    await this.recordAudit(actor, 'watchlist.removed', 'watchlist', entryId, {});
    return { ok: true };
  }

  // ---- Audit Hash Chain ----

  async listAuditEvents(actor: ExpensesPrincipal, limit = 100) {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const rows = await this.repo.listAuditEvents(actor.organizationId, limit);
    return rows.map(toAuditEventRecord);
  }

  async verifyAuditChain(actor: ExpensesPrincipal): Promise<ChainVerifyResult> {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const all = await this.repo.listAllAuditEventsAsc(actor.organizationId);
    return verifyAuditEventChain(all);
  }

  async exportAuditCsv(actor: ExpensesPrincipal): Promise<string> {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const all = await this.repo.listAllAuditEventsAsc(actor.organizationId);
    const header = ['seq', 'created_at', 'actor_role', 'actor_id', 'action', 'target_type', 'target_id', 'prev_hash', 'event_hash', 'payload'].join(',');
    const lines = all.map(e =>
      [
        e.seq,
        e.createdAt.toISOString(),
        e.actorRole,
        e.actorId ?? '',
        e.action,
        e.targetType,
        e.targetId,
        e.prevHash,
        e.eventHash,
        JSON.stringify(e.payload ?? {}),
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    return [header, ...lines].join('\n');
  }

  // ---- Expenses & Invoice Extraction ----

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

    await this.recordAudit(actor, 'expense.created', 'expense', expense.id, {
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
        linkPath: `#expenses/${expense.id}`,
        metadata: { expenseId: expense.id, code: expense.code, priority: 'important', important: true },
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
    const total =
      input.expectedTotalVnd ??
      (input.expectedSubtotalVnd !== undefined || input.expectedVatVnd !== undefined
        ? subtotal + vat
        : expense.expectedTotalVnd);

    const updated = await this.repo.updateExpense(actor.organizationId, expenseId, {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
      expectedSubtotalVnd: subtotal,
      expectedVatVnd: vat,
      expectedTotalVnd: total,
    });
    if (!updated) throw new BusinessError('NOT_FOUND');
    await this.recordAudit(actor, 'expense.updated', 'expense', expense.id, {
      expectedTotalVnd: updated.expectedTotalVnd,
    });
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
    const presigned = this.storage.presignPutObject({ storageKey, mimeType, expiresSec: 600 });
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
      scope: `expense-${expenseId}`,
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
    await this.recordAudit(actor, 'expense.invoice_uploaded', 'expense', expense.id, {
      invoiceId: invoice.id,
      version: invoice.version,
      filename: invoice.filename,
    });

    // Immediate real-time important push notification to the opposite party
    if (actor.role === 'vendor') {
      const staff = await this.repo.listStaffRecipients(actor.organizationId);
      for (const member of staff) {
        if (member.id === actor.id) continue;
        await this.notifyUser({
          organizationId: actor.organizationId,
          recipientUserId: member.id,
          recipientEmail: member.email,
          type: 'INVOICE_UPLOADED',
          title: `Nhà cung cấp vừa nộp hóa đơn: ${expense.code} (v${invoice.version})`,
          body: `${actor.fullName} vừa tải lên tệp "${invoice.filename}" cho khoản chi "${expense.title}". Hệ thống đang trích xuất OCR & quét Fraud Shield.`,
          linkPath: `#expenses/${expense.id}`,
          metadata: {
            expenseId: expense.id,
            invoiceId: invoice.id,
            version: invoice.version,
            filename: invoice.filename,
            uploadedByRole: actor.role,
            priority: 'important',
            important: true,
          },
        });
      }
    } else {
      const vendorUsers = await this.repo.listRecipientsByVendor(actor.organizationId, expense.vendorId);
      const roleLabel = actor.role === 'admin' ? 'Quản trị viên' : 'Kế toán';
      for (const user of vendorUsers) {
        if (user.id === actor.id) continue;
        await this.notifyUser({
          organizationId: actor.organizationId,
          recipientUserId: user.id,
          recipientEmail: user.email,
          type: 'INVOICE_UPLOADED',
          title: `Doanh nghiệp vừa tải hóa đơn/tài liệu: ${expense.code} (v${invoice.version})`,
          body: `${roleLabel} (${actor.fullName}) vừa cập nhật tệp "${invoice.filename}" cho khoản chi "${expense.title}".`,
          linkPath: `#expenses/${expense.id}`,
          metadata: {
            expenseId: expense.id,
            invoiceId: invoice.id,
            version: invoice.version,
            filename: invoice.filename,
            uploadedByRole: actor.role,
            priority: 'important',
            important: true,
          },
        });
      }
    }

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

        const [buyerTaxCode, watchlist, existing] = await Promise.all([
          this.repo.getOrganizationTaxCode(organizationId),
          this.repo.listWatchlistTaxCodes(organizationId),
          this.repo.listExistingHashesAndKeys(organizationId, invoice.id),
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
          runFraudShield: true,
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

        const fraudCount = match.fraudFindings.length;
        const statusSummary =
          fraudCount > 0
            ? `Cảnh báo Fraud Shield (${fraudCount})`
            : match.matchStatus === 'matched'
              ? 'Khớp 8 trường'
              : `Lệch ${match.mismatchReasons.length} trường`;
        const staff = await this.repo.listStaffRecipients(organizationId);
        for (const member of staff) {
          await this.notifyUser({
            organizationId,
            recipientUserId: member.id,
            recipientEmail: member.email,
            type: 'EXTRACTION_COMPLETED',
            title: `OCR hoàn tất: ${expense.code} · ${statusSummary}`,
            body: `Hóa đơn ${invoice.filename} (v${invoice.version}) cho ${expense.code} đã trích xuất xong. ${
              fraudCount > 0
                ? `Fraud Shield phát hiện ${fraudCount} cảnh báo cần kiểm tra ngay.`
                : match.matchStatus === 'matched'
                  ? 'Khớp toàn bộ 8 trường dữ liệu.'
                  : `Phát hiện ${match.mismatchReasons.length} điểm lệch dữ liệu.`
            }`,
            linkPath: `#expenses/${expense.id}`,
            metadata: {
              expenseId: expense.id,
              invoiceId: invoice.id,
              matchStatus: match.matchStatus,
              fraudCount,
              mismatchCount: match.mismatchReasons.length,
              priority: 'important',
              important: true,
            },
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
        metadata: { expenseId: expense.id, invoiceId: invoice.id, jobId, error: lastError, priority: 'important', important: true },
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
    edits: Partial<InvoiceExtractedFields>,
  ) {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    const invoice = await this.repo.getInvoice(actor.organizationId, expenseId, invoiceId);
    if (!expense || !invoice) throw new BusinessError('NOT_FOUND');
    if (expense.status === 'approved') throw new BusinessError('STATE_CONFLICT');
    if (!invoice.isActive || (expense.activeInvoiceId && expense.activeInvoiceId !== invoice.id)) {
      throw new BusinessError('STATE_CONFLICT');
    }

    const mergedEdited: Partial<InvoiceExtractedFields> = {
      ...(invoice.editedFields ?? {}),
      ...edits,
    };
    const effective = mergeExtractedFields(invoice.extractedFields, mergedEdited);
    const [buyerTaxCode, watchlist, existing] = await Promise.all([
      this.repo.getOrganizationTaxCode(actor.organizationId),
      this.repo.listWatchlistTaxCodes(actor.organizationId),
      this.repo.listExistingHashesAndKeys(actor.organizationId, invoice.id),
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
      runFraudShield: true,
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

    await this.recordAudit(actor, 'expense.fields_edited', 'expense', expense.id, {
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
    await this.recordAudit(actor, 'expense.proposed', 'expense', expense.id, { code: expense.code });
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

    await this.recordAudit(actor, `expense.${input.decision}`, 'expense', expense.id, {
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
        linkPath: `#expenses/${expense.id}`,
        metadata: { expenseId: expense.id, decision: input.decision, reason: input.reason, priority: 'important', important: true },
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
