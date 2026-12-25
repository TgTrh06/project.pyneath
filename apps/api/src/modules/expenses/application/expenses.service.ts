import { createHash } from 'node:crypto';
import type {
  ApprovalPolicy,
  BatchExpenseActionInput,
  BatchExpenseActionResult,
  CancelExpenseInput,
  ChainVerifyResult,
  CreateExpenseCommentInput,
  CreateExpenseInput,
  CreateVendorInput,
  CreateWatchlistInput,
  DashboardPipelineStage,
  DashboardSummary,
  DashboardTopVendor,
  EditExpenseInvoiceFieldsInput,
  ExpenseDecisionInput,
  FraudAlertItem,
  FraudAlertsResponse,
  FraudSeverity,
  InvoiceExtractedFields,
  InvoiceOverrideRecord,
  InvoicePrecheckResponse,
  NotificationType,
  ParseExpenseDraftResponse,
  ProposeExpenseInput,
  ReopenExpenseInput,
  ReportAgingBucket,
  ReportCashflowBucket,
  ReportsSummaryResponse,
  ReportVatEntry,
  ReportVendorBreakdown,
  RequestReuploadInput,
  SidebarCountsResponse,
  UpdateExpenseInput,
  UpdateVendorInput,
  VatEligibility,
  VendorInvoiceHistoryItem,
  VendorPortalResponse,
} from '@verune/contracts';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { IdentityAuditEvent, PasswordResetRequestedEvent } from '../../identity/public-api';
import {
  inferAllowedExpenseMimeType,
  inferExpenseDocType,
  mergeExtractedFields,
  toAuditEventRecord,
  toExpenseCommentRecord,
  toExpenseRecord,
  toInvoiceRecord,
  toJobRecord,
  toNotificationRecord,
  toVendorRecord,
  toWatchlistRecord,
  validateMagicBytes,
  type ExpenseEntity,
  type ExpenseInvoiceEntity,
} from '../domain/expenses';
import { verifyAuditEventChain } from '../domain/hash-chain';
import { generateReportsXlsx } from '../domain/xlsx-exporter';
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

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) unless it's a pure negative number
  const safe = FORMULA_PREFIX.test(raw) && !/^-\d+(?:\.\d+)?$/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export class ExpensesService {
  private readonly retryBaseMs: number;
  private readonly actionHits = new Map<string, number[]>();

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

  private enforceRateLimit(bucket: string, key: string, maxRequests: number, windowMs = 60_000): void {
    const now = Date.now();
    const cutoff = now - windowMs;
    const mapKey = `${bucket}:${key}`;
    const existing = (this.actionHits.get(mapKey) ?? []).filter(ts => ts > cutoff);
    if (existing.length >= maxRequests) {
      throw new BusinessError('RATE_LIMITED');
    }
    existing.push(now);
    this.actionHits.set(mapKey, existing);
    if (this.actionHits.size > 2000) {
      for (const [k, hits] of this.actionHits.entries()) {
        const recent = hits.filter(ts => ts > cutoff);
        if (recent.length === 0) this.actionHits.delete(k);
        else this.actionHits.set(k, recent);
      }
    }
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

  async recordExternalAudit(event: IdentityAuditEvent): Promise<void> {
    try {
      await this.repo.appendAuditEvent(event);
    } catch {
      // Never block secondary identity event observers on transient audit append errors.
    }
  }

  private async getApprovalPolicy(organizationId: string): Promise<ApprovalPolicy> {
    if (this.repo.getOrganizationApprovalPolicy) {
      return this.repo.getOrganizationApprovalPolicy(organizationId);
    }
    return {
      tolerancePct: 2,
      toleranceVnd: 50000,
      accountantSelfApproveMaxVnd: 0,
      enforceSeparationOfDuties: false,
    };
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
    let approvedTotalVnd = 0;
    let pendingTotalVnd = 0;
    let pendingReviewTotalVnd = 0;
    let approvedVatVnd = 0;
    let expectedVatTotalVnd = 0;
    let fraudBlockedTotalVnd = 0;
    const fraudExpenseIds = new Set(fraudInvoices.map(inv => inv.expenseId));
    const reviewStatuses = new Set(['matched', 'proposed', 'mismatch', 'failed']);
    const dayCounts = new Map<string, number>();
    const stageMap: Record<DashboardPipelineStage['key'], { count: number; totalVnd: number }> = {
      assigned: { count: 0, totalVnd: 0 },
      processing: { count: 0, totalVnd: 0 },
      attention: { count: 0, totalVnd: 0 },
      review: { count: 0, totalVnd: 0 },
      approved: { count: 0, totalVnd: 0 },
    };
    const vendorTotals = new Map<string, DashboardTopVendor>();

    for (const exp of allExpenses) {
      statusCounts[exp.status] = (statusCounts[exp.status] ?? 0) + 1;
      totalExpectedVnd += exp.expectedTotalVnd;
      if (exp.status === 'approved') {
        approvedTotalVnd += exp.expectedTotalVnd;
        approvedVatVnd += exp.expectedVatVnd;
      } else if (exp.status !== 'rejected') {
        pendingTotalVnd += exp.expectedTotalVnd;
      }
      if (exp.status !== 'rejected') {
        expectedVatTotalVnd += exp.expectedVatVnd;
      }
      if (reviewStatuses.has(exp.status)) {
        pendingReviewTotalVnd += exp.expectedTotalVnd;
      }
      if (fraudExpenseIds.has(exp.id) && exp.status !== 'approved') {
        fraudBlockedTotalVnd += exp.expectedTotalVnd;
      }

      const dayKey = exp.updatedAt.toISOString().slice(0, 10);
      dayCounts.set(dayKey, (dayCounts.get(dayKey) ?? 0) + 1);

      const stageKey: DashboardPipelineStage['key'] =
        exp.status === 'assigned'
          ? 'assigned'
          : exp.status === 'processing'
            ? 'processing'
            : exp.status === 'mismatch' || exp.status === 'failed' || exp.status === 'rejected'
              ? 'attention'
              : exp.status === 'approved'
                ? 'approved'
                : 'review';
      stageMap[stageKey].count += 1;
      stageMap[stageKey].totalVnd += exp.expectedTotalVnd;

      const existingVendor = vendorTotals.get(exp.vendorId) ?? {
        vendorId: exp.vendorId,
        vendorName: exp.vendorName ?? 'Nhà cung cấp',
        vendorTaxCode: exp.vendorTaxCode ?? '',
        expenseCount: 0,
        approvedCount: 0,
        totalVnd: 0,
        approvedVnd: 0,
        outstandingVnd: 0,
      };
      existingVendor.expenseCount += 1;
      existingVendor.totalVnd += exp.expectedTotalVnd;
      if (exp.status === 'approved') {
        existingVendor.approvedCount += 1;
        existingVendor.approvedVnd += exp.expectedTotalVnd;
      } else if (exp.status !== 'rejected') {
        existingVendor.outstandingVnd += exp.expectedTotalVnd;
      }
      vendorTotals.set(exp.vendorId, existingVendor);
    }

    const totalExpenses = allExpenses.length;
    const pendingReview =
      (statusCounts.proposed ?? 0) +
      (statusCounts.mismatch ?? 0) +
      (statusCounts.matched ?? 0) +
      (statusCounts.failed ?? 0);
    const approvedCount = statusCounts.approved ?? 0;
    const evaluatedCount = (statusCounts.matched ?? 0) + (statusCounts.mismatch ?? 0) + (statusCounts.proposed ?? 0) + approvedCount + (statusCounts.rejected ?? 0);
    const cleanCount = (statusCounts.matched ?? 0) + (statusCounts.proposed ?? 0) + approvedCount;
    const matchedRatePct = evaluatedCount > 0 ? Math.round((cleanCount / evaluatedCount) * 100) : 0;

    // 84-day activity array retained for contract backwards-compatibility
    const today = new Date();
    const activityDays: Array<{ date: string; count: number }> = [];
    for (let i = 83; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
      const key = d.toISOString().slice(0, 10);
      activityDays.push({ date: key, count: dayCounts.get(key) ?? 0 });
    }

    const pipelineStages: DashboardPipelineStage[] = [
      { key: 'assigned', label: 'Chờ NCC gửi hóa đơn', filterStatus: 'assigned', ...stageMap.assigned },
      { key: 'processing', label: 'Đang nhận & đối chiếu OCR', filterStatus: 'processing', ...stageMap.processing },
      { key: 'attention', label: 'Tạm giữ · Lệch / Từ chối', filterStatus: 'mismatch', ...stageMap.attention },
      { key: 'review', label: 'Hợp lệ · Chờ duyệt chi', filterStatus: 'proposed', ...stageMap.review },
      { key: 'approved', label: 'Đã duyệt chi thanh toán', filterStatus: 'approved', ...stageMap.approved },
    ];

    const topVendors = [...vendorTotals.values()]
      .sort((a, b) => b.totalVnd - a.totalVnd)
      .slice(0, 5);

    const actionableStatuses = new Set(['proposed', 'mismatch', 'matched', 'failed']);
    const actionableExpenses = allExpenses
      .filter(e => actionableStatuses.has(e.status))
      .slice(0, 8)
      .map(toExpenseRecord);

    const awaitingInvoiceExpenses = allExpenses
      .filter(e => e.status === 'assigned')
      .sort((a, b) => {
        const dueA = a.dueDate ?? '9999-12-31';
        const dueB = b.dueDate ?? '9999-12-31';
        if (dueA !== dueB) return dueA.localeCompare(dueB);
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      })
      .slice(0, 10)
      .map(toExpenseRecord);

    return {
      totalExpenses,
      pendingReview,
      approvedCount,
      matchedRatePct,
      fraudAlertCount: fraudInvoices.length,
      totalExpectedVnd,
      approvedTotalVnd,
      pendingTotalVnd,
      pendingReviewTotalVnd,
      approvedVatVnd,
      expectedVatTotalVnd,
      fraudBlockedTotalVnd,
      statusCounts,
      activityDays,
      pipelineStages,
      topVendors,
      actionableExpenses,
      awaitingInvoiceExpenses,
    };
  }

  async getSidebarCounts(actor: ExpensesPrincipal): Promise<SidebarCountsResponse> {
    const unreadNotifications = await this.repo.countUnreadNotifications(actor.organizationId, actor.id);
    if (actor.role === 'vendor') {
      const expenses = actor.vendorId
        ? await this.repo.listExpenses(actor.organizationId, { vendorId: actor.vendorId })
        : [];
      const vendorActionCount = expenses.filter(
        e => e.status === 'assigned' || e.status === 'rejected' || e.status === 'failed',
      ).length;
      return {
        reviewQueueCount: 0,
        fraudAlertCount: 0,
        vendorActionCount,
        unreadNotifications,
      };
    }

    const [expenses, fraudInvoices] = await Promise.all([
      this.repo.listExpenses(actor.organizationId),
      this.repo.listActiveInvoicesWithFraud(actor.organizationId),
    ]);
    const reviewQueueCount = expenses.filter(
      e => e.status === 'mismatch' || e.status === 'failed' || e.status === 'matched' || e.status === 'proposed',
    ).length;
    return {
      reviewQueueCount,
      fraudAlertCount: fraudInvoices.length,
      vendorActionCount: 0,
      unreadNotifications,
    };
  }

  async listFraudAlerts(actor: ExpensesPrincipal): Promise<FraudAlertsResponse> {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const [expenses, fraudInvoices] = await Promise.all([
      this.repo.listExpenses(actor.organizationId),
      this.repo.listActiveInvoicesWithFraud(actor.organizationId),
    ]);
    const expenseById = new Map(expenses.map(e => [e.id, e]));
    const severityRank: Record<FraudSeverity, number> = {
      critical: 4,
      high: 3,
      medium: 2,
      low: 1,
    };

    const counts = { total: 0, critical: 0, high: 0, medium: 0, low: 0 };
    const items: FraudAlertItem[] = [];

    for (const inv of fraudInvoices) {
      const exp = expenseById.get(inv.expenseId);
      if (!exp || inv.fraudFindings.length === 0) continue;
      let highest: FraudSeverity = 'low';
      for (const f of inv.fraudFindings) {
        if (severityRank[f.severity] > severityRank[highest]) highest = f.severity;
      }
      counts.total += 1;
      counts[highest] += 1;
      items.push({
        invoiceId: inv.id,
        expenseId: exp.id,
        expenseCode: exp.code,
        expenseTitle: exp.title,
        expenseStatus: exp.status,
        vendorId: exp.vendorId,
        vendorName: exp.vendorName ?? 'Nhà cung cấp',
        vendorTaxCode: exp.vendorTaxCode ?? '',
        filename: inv.filename,
        version: inv.version,
        matchStatus: inv.matchStatus,
        expectedTotalVnd: exp.expectedTotalVnd,
        updatedAt: inv.updatedAt.toISOString(),
        highestSeverity: highest,
        findings: inv.fraudFindings,
      });
    }

    items.sort((a, b) => {
      const rankDelta = severityRank[b.highestSeverity] - severityRank[a.highestSeverity];
      if (rankDelta !== 0) return rankDelta;
      return b.updatedAt.localeCompare(a.updatedAt);
    });

    return { items, counts };
  }

  async getReportsSummary(
    actor: ExpensesPrincipal,
    range?: { from?: string; to?: string },
  ): Promise<ReportsSummaryResponse> {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const fromIso = range?.from && /^\d{4}-\d{2}-\d{2}$/.test(range.from) ? range.from : null;
    const toIso = range?.to && /^\d{4}-\d{2}-\d{2}$/.test(range.to) ? range.to : null;

    const toVnDate = (d: Date): string => {
      // Asia/Ho_Chi_Minh is fixed UTC+7 (no DST)
      return new Date(d.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
    };
    const todayVn = toVnDate(new Date());
    const parseIsoDayUtc = (iso: string): number => {
      const [y, m, d] = iso.split('-').map(n => Number.parseInt(n, 10));
      return Date.UTC(y || 1970, (m || 1) - 1, d || 1);
    };
    const todayUtcMs = parseIsoDayUtc(todayVn);

    const [allExpenses, allInvoices, allVendors] = await Promise.all([
      this.repo.listExpenses(actor.organizationId),
      this.repo.listAllOrgInvoices(actor.organizationId),
      this.repo.listVendors(actor.organizationId),
    ]);

    const vendorCodeById = new Map(allVendors.map(v => [v.id, v.code]));

    const activeInvoiceByExpense = new Map<string, ExpenseInvoiceEntity>();
    for (const inv of allInvoices) {
      if (inv.isActive && !activeInvoiceByExpense.has(inv.expenseId)) {
        activeInvoiceByExpense.set(inv.expenseId, inv);
      }
    }

    // Filter period by official invoice issueDate (NLap) when present, falling back to createdAt in Asia/Ho_Chi_Minh (UTC+7)
    const filteredExpenses = allExpenses.filter(exp => {
      const inv = activeInvoiceByExpense.get(exp.id);
      const merged = inv ? mergeExtractedFields(inv.extractedFields, inv.editedFields) : null;
      const effectiveDay =
        merged?.issueDate && /^\d{4}-\d{2}-\d{2}$/.test(merged.issueDate)
          ? merged.issueDate
          : toVnDate(exp.createdAt);
      if (fromIso && effectiveDay < fromIso) return false;
      if (toIso && effectiveDay > toIso) return false;
      return true;
    });

    let approvedCount = 0;
    let pendingCount = 0;
    let evaluatedCount = 0;
    let cleanCount = 0;
    let fraudCount = 0;
    let subtotalVnd = 0;
    let vatVnd = 0;
    let totalVnd = 0;
    let deductibleCount = 0;
    let deductibleSubtotalVnd = 0;
    let deductibleVatVnd = 0;
    let deductibleTotalVnd = 0;
    let pendingVatVnd = 0;
    let ineligibleVatVnd = 0;

    const agingMap: Record<ReportAgingBucket['key'], ReportAgingBucket> = {
      current: { key: 'current', count: 0, totalVnd: 0 },
      overdue_1_30: { key: 'overdue_1_30', count: 0, totalVnd: 0 },
      overdue_31_60: { key: 'overdue_31_60', count: 0, totalVnd: 0 },
      overdue_60_plus: { key: 'overdue_60_plus', count: 0, totalVnd: 0 },
    };

    const cashflowMap: Record<ReportCashflowBucket['key'], ReportCashflowBucket> = {
      overdue: { key: 'overdue', labelVi: 'Đã quá hạn', labelEn: 'Overdue', count: 0, totalVnd: 0 },
      next_7d: { key: 'next_7d', labelVi: 'Trong 7 ngày tới', labelEn: 'Next 7 days', count: 0, totalVnd: 0 },
      next_14d: { key: 'next_14d', labelVi: '8 – 14 ngày tới', labelEn: '8 – 14 days', count: 0, totalVnd: 0 },
      next_30d: { key: 'next_30d', labelVi: '15 – 30 ngày tới', labelEn: '15 – 30 days', count: 0, totalVnd: 0 },
      later: { key: 'later', labelVi: 'Sau 30 ngày', labelEn: '30+ days', count: 0, totalVnd: 0 },
      no_due_date: { key: 'no_due_date', labelVi: 'Chưa gắn hạn chi', labelEn: 'No due date', count: 0, totalVnd: 0 },
    };

    const vendorMap = new Map<string, ReportVendorBreakdown>();
    const vatRegister: ReportVatEntry[] = [];

    for (const exp of filteredExpenses) {
      const inv = activeInvoiceByExpense.get(exp.id);
      const merged = inv ? mergeExtractedFields(inv.extractedFields, inv.editedFields) : null;
      const hasExtractedTotal = Boolean(merged && merged.totalVnd !== 0);
      const lineSub = hasExtractedTotal && merged ? merged.subtotalVnd : exp.expectedSubtotalVnd;
      const lineVat = hasExtractedTotal && merged ? merged.vatAmountVnd : exp.expectedVatVnd;
      const lineTotal = hasExtractedTotal && merged ? merged.totalVnd : exp.expectedTotalVnd;
      const invFraudCount = inv?.fraudFindings.length ?? 0;
      const hasCriticalFraud = Boolean(inv?.fraudFindings.some(f => f.severity === 'critical'));

      // Strict TT80 Input VAT Eligibility classification
      let vatEligibility: VatEligibility;
      if (exp.status === 'cancelled' || exp.status === 'rejected') {
        vatEligibility = 'ineligible';
      } else if (exp.status === 'approved') {
        vatEligibility = hasCriticalFraud ? 'ineligible' : 'deductible';
      } else {
        vatEligibility = 'pending';
      }

      const isCancelled = exp.status === 'cancelled';
      if (!isCancelled) {
        subtotalVnd += lineSub;
        vatVnd += lineVat;
        totalVnd += lineTotal;
        if (invFraudCount > 0) fraudCount += 1;
      }

      if (vatEligibility === 'deductible') {
        deductibleCount += 1;
        deductibleSubtotalVnd += lineSub;
        deductibleVatVnd += lineVat;
        deductibleTotalVnd += lineTotal;
      } else if (vatEligibility === 'pending') {
        pendingVatVnd += lineVat;
      } else if (!isCancelled) {
        ineligibleVatVnd += lineVat;
      }

      if (exp.status === 'approved') approvedCount += 1;
      const isOpenObligation =
        exp.status === 'assigned' ||
        exp.status === 'processing' ||
        exp.status === 'mismatch' ||
        exp.status === 'matched' ||
        exp.status === 'proposed' ||
        exp.status === 'failed';
      if (isOpenObligation) {
        pendingCount += 1;
        // AP Aging & Cashflow Forecast for open payables
        if (exp.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(exp.dueDate)) {
          const deltaDays = Math.round((parseIsoDayUtc(exp.dueDate) - todayUtcMs) / 86_400_000);
          if (deltaDays >= 0) {
            agingMap.current.count += 1;
            agingMap.current.totalVnd += lineTotal;
            if (deltaDays <= 7) {
              cashflowMap.next_7d.count += 1;
              cashflowMap.next_7d.totalVnd += lineTotal;
            } else if (deltaDays <= 14) {
              cashflowMap.next_14d.count += 1;
              cashflowMap.next_14d.totalVnd += lineTotal;
            } else if (deltaDays <= 30) {
              cashflowMap.next_30d.count += 1;
              cashflowMap.next_30d.totalVnd += lineTotal;
            } else {
              cashflowMap.later.count += 1;
              cashflowMap.later.totalVnd += lineTotal;
            }
          } else {
            const overdueDays = -deltaDays;
            cashflowMap.overdue.count += 1;
            cashflowMap.overdue.totalVnd += lineTotal;
            if (overdueDays <= 30) {
              agingMap.overdue_1_30.count += 1;
              agingMap.overdue_1_30.totalVnd += lineTotal;
            } else if (overdueDays <= 60) {
              agingMap.overdue_31_60.count += 1;
              agingMap.overdue_31_60.totalVnd += lineTotal;
            } else {
              agingMap.overdue_60_plus.count += 1;
              agingMap.overdue_60_plus.totalVnd += lineTotal;
            }
          }
        } else {
          agingMap.current.count += 1;
          agingMap.current.totalVnd += lineTotal;
          cashflowMap.no_due_date.count += 1;
          cashflowMap.no_due_date.totalVnd += lineTotal;
        }
      }

      if (['matched', 'mismatch', 'proposed', 'approved', 'rejected'].includes(exp.status)) {
        evaluatedCount += 1;
        if (['matched', 'proposed', 'approved'].includes(exp.status)) cleanCount += 1;
      }

      const vName = exp.vendorName ?? 'Nhà cung cấp';
      const vTax = exp.vendorTaxCode ?? '';
      if (!isCancelled) {
        const existingVendor = vendorMap.get(exp.vendorId) ?? {
          vendorId: exp.vendorId,
          vendorName: vName,
          vendorTaxCode: vTax,
          expenseCount: 0,
          approvedCount: 0,
          totalSubtotalVnd: 0,
          totalVatVnd: 0,
          totalVnd: 0,
          fraudCount: 0,
        };
        existingVendor.expenseCount += 1;
        if (exp.status === 'approved') existingVendor.approvedCount += 1;
        existingVendor.totalSubtotalVnd += lineSub;
        existingVendor.totalVatVnd += lineVat;
        existingVendor.totalVnd += lineTotal;
        if (invFraudCount > 0) existingVendor.fraudCount += 1;
        vendorMap.set(exp.vendorId, existingVendor);
      }

      const effectiveIssueDate =
        merged?.issueDate && /^\d{4}-\d{2}-\d{2}$/.test(merged.issueDate)
          ? merged.issueDate
          : toVnDate(exp.createdAt);

      vatRegister.push({
        expenseId: exp.id,
        expenseCode: exp.code,
        expenseTitle: exp.title,
        expenseStatus: exp.status,
        vendorCode: vendorCodeById.get(exp.vendorId) ?? '',
        vendorName: vName,
        vendorTaxCode: vTax,
        invoiceNumber: merged?.invoiceNumber ?? '',
        invoiceSeries: merged?.invoiceSeries ?? '',
        issueDate: effectiveIssueDate,
        dueDate: exp.dueDate,
        vatRatePct:
          exp.vatRatePct ??
          (lineSub > 0 ? Math.round((lineVat / lineSub) * 100) : null),
        subtotalVnd: lineSub,
        vatAmountVnd: lineVat,
        totalVnd: lineTotal,
        matchStatus: inv?.matchStatus ?? 'pending',
        fraudCount: invFraudCount,
        vatEligibility,
      });
    }

    const byVendor = [...vendorMap.values()].sort((a, b) => b.totalVnd - a.totalVnd);

    return {
      period: { from: fromIso, to: toIso },
      totals: {
        expenseCount: filteredExpenses.filter(e => e.status !== 'cancelled').length,
        approvedCount,
        pendingCount,
        matchedRatePct: evaluatedCount > 0 ? Math.round((cleanCount / evaluatedCount) * 100) : 0,
        fraudCount,
        subtotalVnd,
        vatVnd,
        totalVnd,
        deductibleCount,
        deductibleSubtotalVnd,
        deductibleVatVnd,
        deductibleTotalVnd,
        pendingVatVnd,
        ineligibleVatVnd,
      },
      byVendor,
      vatRegister,
      apAging: [
        agingMap.current,
        agingMap.overdue_1_30,
        agingMap.overdue_31_60,
        agingMap.overdue_60_plus,
      ],
      cashflowForecast: [
        cashflowMap.overdue,
        cashflowMap.next_7d,
        cashflowMap.next_14d,
        cashflowMap.next_30d,
        cashflowMap.later,
        cashflowMap.no_due_date,
      ],
    };
  }

  async exportReportsXlsx(
    actor: ExpensesPrincipal,
    range?: { from?: string; to?: string },
  ): Promise<Buffer> {
    const summary = await this.getReportsSummary(actor, range);
    return generateReportsXlsx(summary);
  }

  async exportReportsCsv(
    actor: ExpensesPrincipal,
    format: 'vat_csv' | 'vendor_csv' | 'misa_csv',
    range?: { from?: string; to?: string },
  ): Promise<string> {
    const summary = await this.getReportsSummary(actor, range);
    if (format === 'vendor_csv') {
      const header = [
        'Mã số thuế',
        'Nhà cung cấp',
        'Số khoản chi',
        'Đã duyệt',
        'Tiền trước thuế (VND)',
        'Thuế GTGT (VND)',
        'Tổng thanh toán (VND)',
        'Số hồ sơ cảnh báo Fraud',
      ];
      const rows = summary.byVendor.map(v =>
        [
          v.vendorTaxCode,
          v.vendorName,
          v.expenseCount,
          v.approvedCount,
          v.totalSubtotalVnd,
          v.totalVatVnd,
          v.totalVnd,
          v.fraudCount,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
      return `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\r\n')}\r\n`;
    }

    if (format === 'misa_csv') {
      const header = [
        'Ngày hạch toán',
        'Ngày chứng từ',
        'Số chứng từ',
        'Diễn giải',
        'Mã NCC',
        'Tên nhà cung cấp',
        'MST',
        'TK Nợ chi phí',
        'TK Thuế GTGT',
        'TK Có công nợ',
        'Tiền hàng (VND)',
        'Thuế GTGT (VND)',
        'Tổng tiền (VND)',
        'Ký hiệu HĐ',
        'Số hóa đơn',
        'Ngày hóa đơn',
        'Trạng thái khấu trừ',
      ];
      const rows = summary.vatRegister
        .filter(r => r.expenseStatus !== 'cancelled')
        .map(r =>
          [
            r.issueDate,
            r.issueDate,
            r.expenseCode,
            r.expenseTitle,
            r.vendorCode ?? '',
            r.vendorName,
            r.vendorTaxCode,
            '642',
            '1331',
            '331',
            r.subtotalVnd,
            r.vatAmountVnd,
            r.totalVnd,
            r.invoiceSeries,
            r.invoiceNumber,
            r.issueDate,
            r.vatEligibility,
          ]
            .map(escapeCsvCell)
            .join(','),
        );
      return `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\r\n')}\r\n`;
    }

    const header = [
      'Mã chi phí',
      'Nội dung',
      'Trạng thái',
      'Điều kiện khấu trừ (TT80)',
      'Nhà cung cấp',
      'MST bên bán',
      'Ký hiệu HĐ',
      'Số hóa đơn',
      'Ngày lập',
      'Tiền trước thuế (VND)',
      'Thuế GTGT (VND)',
      'Tổng cộng (VND)',
      'Đối chiếu OCR',
      'Cảnh báo Fraud',
    ];
    const rows = summary.vatRegister.map(r =>
      [
        r.expenseCode,
        r.expenseTitle,
        r.expenseStatus,
        r.vatEligibility,
        r.vendorName,
        r.vendorTaxCode,
        r.invoiceSeries,
        r.invoiceNumber,
        r.issueDate,
        r.subtotalVnd,
        r.vatAmountVnd,
        r.totalVnd,
        r.matchStatus,
        r.fraudCount,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    return `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\r\n')}\r\n`;
  }

  async getVendorPortal(actor: ExpensesPrincipal): Promise<VendorPortalResponse> {
    if (actor.role !== 'vendor' || !actor.vendorId) throw new BusinessError('FORBIDDEN');
    const [vendor, expenses, orgInvoices] = await Promise.all([
      this.repo.getVendor(actor.organizationId, actor.vendorId),
      this.repo.listExpenses(actor.organizationId, { vendorId: actor.vendorId }),
      this.repo.listAllOrgInvoices(actor.organizationId),
    ]);

    const expenseById = new Map(expenses.map(e => [e.id, e]));
    const vendorInvoices = orgInvoices.filter(inv => expenseById.has(inv.expenseId));

    const urgentStatuses = new Set(['assigned', 'rejected', 'failed']);
    const processingStatuses = new Set(['processing', 'matched', 'mismatch', 'proposed']);

    const urgentExpenses = expenses
      .filter(e => urgentStatuses.has(e.status))
      .sort((a, b) => {
        // Rejected / failed first, then earliest dueDate
        const pa = a.status === 'rejected' || a.status === 'failed' ? 0 : 1;
        const pb = b.status === 'rejected' || b.status === 'failed' ? 0 : 1;
        if (pa !== pb) return pa - pb;
        return (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31');
      });

    let processingCount = 0;
    let approvedCount = 0;
    let approvedTotalVnd = 0;
    let pendingTotalVnd = 0;
    let submittedExpensesCount = 0;
    let firstPassCleanCount = 0;

    const invoicesByExpense = new Map<string, ExpenseInvoiceEntity[]>();
    for (const inv of vendorInvoices) {
      const list = invoicesByExpense.get(inv.expenseId) ?? [];
      list.push(inv);
      invoicesByExpense.set(inv.expenseId, list);
    }

    for (const exp of expenses) {
      if (processingStatuses.has(exp.status)) {
        processingCount += 1;
        pendingTotalVnd += exp.expectedTotalVnd;
      } else if (exp.status === 'approved') {
        approvedCount += 1;
        approvedTotalVnd += exp.expectedTotalVnd;
      } else if (urgentStatuses.has(exp.status)) {
        pendingTotalVnd += exp.expectedTotalVnd;
      }

      const versions = invoicesByExpense.get(exp.id) ?? [];
      if (versions.length > 0) {
        submittedExpensesCount += 1;
        const v1 = versions.find(v => v.version === 1);
        if (v1 && v1.matchStatus === 'matched' && v1.fraudFindings.length === 0) {
          firstPassCleanCount += 1;
        }
      }
    }

    const invoiceHistory: VendorInvoiceHistoryItem[] = vendorInvoices.map(inv => {
      const exp = expenseById.get(inv.expenseId)!;
      const merged = mergeExtractedFields(inv.extractedFields, inv.editedFields);
      return {
        invoiceId: inv.id,
        expenseId: exp.id,
        expenseCode: exp.code,
        expenseTitle: exp.title,
        expenseStatus: exp.status,
        decisionReason: exp.decisionReason,
        dueDate: exp.dueDate,
        version: inv.version,
        isActive: inv.isActive,
        filename: inv.filename,
        matchStatus: inv.matchStatus,
        mismatchCount: inv.mismatchReasons.length,
        fraudCount: inv.fraudFindings.length,
        expectedTotalVnd: exp.expectedTotalVnd,
        extractedTotalVnd: merged ? merged.totalVnd : null,
        createdAt: inv.createdAt.toISOString(),
      };
    });

    return {
      vendor: vendor ? toVendorRecord(vendor) : null,
      kpis: {
        totalAssigned: expenses.length,
        urgentActionCount: urgentExpenses.length,
        processingCount,
        approvedCount,
        approvedTotalVnd,
        pendingTotalVnd,
        firstPassRatePct:
          submittedExpensesCount > 0 ? Math.round((firstPassCleanCount / submittedExpensesCount) * 100) : 100,
      },
      urgentExpenses: urgentExpenses.map(toExpenseRecord),
      invoiceHistory,
    };
  }

  async exportVendorStatementsCsv(actor: ExpensesPrincipal): Promise<string> {
    const portal = await this.getVendorPortal(actor);
    const header = [
      'Mã chi phí',
      'Nội dung',
      'Phiên bản HĐ',
      'Tệp hóa đơn',
      'Trạng thái hồ sơ',
      'Kết quả đối chiếu',
      'Giá trị dự kiến (VND)',
      'Giá trị trích xuất (VND)',
      'Hạn nộp',
      'Ngày tải lên',
      'Ghi chú duyệt/từ chối',
    ];
    const rows = portal.invoiceHistory.map(row =>
      [
        row.expenseCode,
        row.expenseTitle,
        `v${row.version}`,
        row.filename,
        row.expenseStatus,
        row.matchStatus,
        row.expectedTotalVnd,
        row.extractedTotalVnd ?? '',
        row.dueDate ?? '',
        row.createdAt.slice(0, 10),
        row.decisionReason ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    return `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\r\n')}\r\n`;
  }

  async precheckInvoice(
    actor: ExpensesPrincipal,
    expenseId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer; sha256: string },
  ): Promise<InvoicePrecheckResponse> {
    this.enforceRateLimit('precheck', `${actor.organizationId}:${actor.id}`, 20, 60_000);
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    this.ensureCanAccessExpense(actor, expense);

    const safeMime = inferAllowedExpenseMimeType(file.originalname, file.mimetype);
    if (!safeMime) throw new BusinessError('VALIDATION_FAILED');
    if (file.size <= 0 || file.size > 25 * 1024 * 1024) throw new BusinessError('VALIDATION_FAILED');
    if (!validateMagicBytes(safeMime, file.buffer)) {
      throw new BusinessError('VALIDATION_FAILED', {
        message: 'Nội dung tệp không khớp định dạng XML/PDF/JPG/PNG hợp lệ.',
      });
    }

    const docType = inferExpenseDocType(file.originalname, safeMime);
    const extracted = await this.agent.extract({
      filename: file.originalname,
      mimeType: safeMime,
      docType,
      content: file.buffer,
    });

    const [buyerTaxCode, watchlist, existing, policy] = await Promise.all([
      this.repo.getOrganizationTaxCode(actor.organizationId),
      this.repo.listWatchlistTaxCodes(actor.organizationId),
      this.repo.listExistingHashesAndKeys(actor.organizationId, { excludeExpenseId: expense.id }),
      this.getApprovalPolicy(actor.organizationId),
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
      tolerancePct: policy.tolerancePct,
      toleranceVnd: policy.toleranceVnd,
      runFraudShield: true,
      sha256: file.sha256,
      existingDocHashes: existing.hashes,
      existingInvoiceKeys: existing.invoiceKeys,
      hasDigitalSignature: extracted.hasDigitalSignature,
      watchlistTaxCodes: watchlist,
    });

    return {
      filename: file.originalname,
      extractionProvider: extracted.provider,
      hasDigitalSignature: extracted.hasDigitalSignature,
      signatureValid: extracted.signatureValid ?? null,
      signatureDetails: extracted.signatureDetails ?? null,
      templateCode: extracted.templateCode ?? null,
      taxAuthorityCode: extracted.taxAuthorityCode ?? null,
      lineItems: extracted.lineItems ?? [],
      fieldConfidences: extracted.fieldConfidences ?? {},
      extractedFields: extracted.fields,
      matchStatus: match.matchStatus,
      mismatchReasons: match.mismatchReasons,
      fraudFindings: match.fraudFindings,
      withinTolerance: match.withinTolerance,
      deltaTotalVnd: match.deltaTotalVnd,
    };
  }

  async parseExpenseDraft(
    actor: ExpensesPrincipal,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ): Promise<ParseExpenseDraftResponse> {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    this.enforceRateLimit('parse-draft', `${actor.organizationId}:${actor.id}`, 20, 60_000);

    const safeMime = inferAllowedExpenseMimeType(file.originalname, file.mimetype);
    if (!safeMime) throw new BusinessError('VALIDATION_FAILED');
    if (file.size <= 0 || file.size > 25 * 1024 * 1024) throw new BusinessError('VALIDATION_FAILED');
    if (!validateMagicBytes(safeMime, file.buffer)) {
      throw new BusinessError('VALIDATION_FAILED', {
        message: 'Nội dung tệp không khớp định dạng XML/PDF/JPG/PNG hợp lệ.',
      });
    }

    const docType = inferExpenseDocType(file.originalname, safeMime);
    const [extracted, vendors] = await Promise.all([
      this.agent.extract({
        filename: file.originalname,
        mimeType: safeMime,
        docType,
        content: file.buffer,
      }),
      this.repo.listVendors(actor.organizationId),
    ]);

    const sellerMst = extracted.fields.sellerTaxCode.trim();
    const matchedVendor = sellerMst
      ? vendors.find(v => v.status === 'active' && v.taxCode.trim() === sellerMst) ?? null
      : null;

    let suggestedVatRatePct: number | null = null;
    if (extracted.lineItems && extracted.lineItems.length > 0) {
      suggestedVatRatePct = Math.round(extracted.lineItems[0].vatRate);
    } else if (extracted.fields.subtotalVnd > 0) {
      const ratio = (extracted.fields.vatAmountVnd / extracted.fields.subtotalVnd) * 100;
      const standardRates = [0, 5, 8, 10];
      const closest = standardRates.reduce((best, r) =>
        Math.abs(r - ratio) < Math.abs(best - ratio) ? r : best,
      );
      if (Math.abs(closest - ratio) <= 1.2) suggestedVatRatePct = closest;
    }

    const firstDesc = extracted.lineItems?.[0]?.description?.trim();
    const suggestedTitle =
      firstDesc ||
      (extracted.fields.invoiceNumber
        ? `Hóa đơn ${extracted.fields.invoiceSeries ? `${extracted.fields.invoiceSeries}-` : ''}${extracted.fields.invoiceNumber}${matchedVendor ? ` · ${matchedVendor.name}` : ''}`.slice(0, 140)
        : file.originalname.replace(/\.[^.]+$/, '').slice(0, 140));

    return {
      filename: file.originalname,
      extractionProvider: extracted.provider,
      suggestedTitle,
      suggestedVatRatePct,
      matchedVendorId: matchedVendor?.id ?? null,
      matchedVendorName: matchedVendor?.name ?? null,
      templateCode: extracted.templateCode ?? null,
      taxAuthorityCode: extracted.taxAuthorityCode ?? null,
      hasDigitalSignature: extracted.hasDigitalSignature,
      signatureValid: extracted.signatureValid ?? null,
      signatureDetails: extracted.signatureDetails ?? null,
      lineItems: extracted.lineItems ?? [],
      fieldConfidences: extracted.fieldConfidences ?? {},
      extractedFields: extracted.fields,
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
    const code =
      input.code?.trim() ||
      (this.repo.nextSequenceCode
        ? await this.repo.nextSequenceCode(actor.organizationId, 'vendor', 'NCC-', 4)
        : `NCC-${Math.floor(1000 + Math.random() * 9000)}`);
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

  async listAuditEvents(actor: ExpensesPrincipal, limit = 100, offset = 0) {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const safeLimit = Math.max(1, Math.min(500, limit));
    const safeOffset = Math.max(0, offset);
    const rows = await this.repo.listAuditEvents(actor.organizationId, safeLimit, safeOffset);
    return rows.map(toAuditEventRecord);
  }

  async listAuditEventsPage(actor: ExpensesPrincipal, limit = 100, offset = 0) {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const safeLimit = Math.max(1, Math.min(500, limit));
    const safeOffset = Math.max(0, offset);
    const [rows, total] = await Promise.all([
      this.repo.listAuditEvents(actor.organizationId, safeLimit, safeOffset),
      this.repo.countAuditEvents
        ? this.repo.countAuditEvents(actor.organizationId)
        : Promise.resolve(safeOffset + safeLimit),
    ]);
    const events = rows.map(toAuditEventRecord);
    return {
      events,
      total: Math.max(total, safeOffset + events.length),
      hasMore: this.repo.countAuditEvents
        ? safeOffset + events.length < total
        : events.length === safeLimit,
    };
  }

  async verifyAuditChain(actor: ExpensesPrincipal): Promise<ChainVerifyResult> {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const all = await this.repo.listAllAuditEventsAsc(actor.organizationId);
    return verifyAuditEventChain(all);
  }

  async exportAuditCsv(actor: ExpensesPrincipal): Promise<string> {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const all = await this.repo.listAllAuditEventsAsc(actor.organizationId);
    const header = [
      'seq',
      'created_at',
      'actor_role',
      'actor_id',
      'action',
      'target_type',
      'target_id',
      'prev_hash',
      'event_hash',
      'payload',
    ]
      .map(escapeCsvCell)
      .join(',');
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
    return `\uFEFF${[header, ...lines].join('\r\n')}\r\n`;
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
    const [invoices, jobs, comments] = await Promise.all([
      this.repo.listInvoices(actor.organizationId, expenseId),
      this.repo.listJobs(actor.organizationId, expenseId),
      this.repo.listComments ? this.repo.listComments(actor.organizationId, expenseId) : Promise.resolve([]),
    ]);
    const activeInvoice =
      invoices.find(i => i.id === expense.activeInvoiceId) ?? invoices.find(i => i.isActive) ?? null;
    return {
      expense: toExpenseRecord(expense),
      activeInvoice: activeInvoice ? toInvoiceRecord(activeInvoice) : null,
      invoices: invoices.map(toInvoiceRecord),
      jobs: jobs.map(toJobRecord),
      comments: comments.map(toExpenseCommentRecord),
    };
  }

  async createExpense(actor: ExpensesPrincipal, input: CreateExpenseInput) {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const vendor = await this.repo.getVendor(actor.organizationId, input.vendorId);
    if (!vendor) throw new BusinessError('NOT_FOUND');
    if (vendor.status !== 'active') {
      throw new BusinessError('STATE_CONFLICT', {
        message: 'Nhà cung cấp đang tạm ngưng hoạt động, không thể giao khoản chi mới.',
      });
    }
    const expectedTotalVnd = input.expectedTotalVnd ?? input.expectedSubtotalVnd + input.expectedVatVnd;
    const explicitCode = input.code?.trim();
    const year = new Date().getUTCFullYear();
    let expense: ExpenseEntity | undefined;
    const maxAttempts = explicitCode ? 1 : 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const code =
        explicitCode ||
        (this.repo.nextSequenceCode
          ? await this.repo.nextSequenceCode(actor.organizationId, `expense:${year}`, `EXP-${year}-`, 4)
          : `EXP-${year}-${Math.floor(1000 + Math.random() * 9000)}`);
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
          vatRatePct: input.vatRatePct ?? null,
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
    if (expense.status === 'approved' || expense.status === 'cancelled') {
      throw new BusinessError('STATE_CONFLICT');
    }

    const subtotal = input.expectedSubtotalVnd ?? expense.expectedSubtotalVnd;
    const vat = input.expectedVatVnd ?? expense.expectedVatVnd;
    const total =
      input.expectedTotalVnd ??
      (input.expectedSubtotalVnd !== undefined || input.expectedVatVnd !== undefined
        ? subtotal + vat
        : expense.expectedTotalVnd);

    const amountsChanged =
      subtotal !== expense.expectedSubtotalVnd ||
      vat !== expense.expectedVatVnd ||
      total !== expense.expectedTotalVnd;

    let updated = await this.repo.updateExpense(actor.organizationId, expenseId, {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
      ...(input.vatRatePct !== undefined ? { vatRatePct: input.vatRatePct } : {}),
      expectedSubtotalVnd: subtotal,
      expectedVatVnd: vat,
      expectedTotalVnd: total,
    });
    if (!updated) throw new BusinessError('NOT_FOUND');

    // Re-evaluate active invoice whenever expected amounts change so match status never goes stale.
    if (amountsChanged && updated.activeInvoiceId) {
      const activeInvoice = await this.repo.getInvoice(
        actor.organizationId,
        expense.id,
        updated.activeInvoiceId,
      );
      if (activeInvoice && (activeInvoice.extractedFields || activeInvoice.editedFields)) {
        const effective = mergeExtractedFields(activeInvoice.extractedFields, activeInvoice.editedFields);
        const [buyerTaxCode, watchlist, existing, policy] = await Promise.all([
          this.repo.getOrganizationTaxCode(actor.organizationId),
          this.repo.listWatchlistTaxCodes(actor.organizationId),
          this.repo.listExistingHashesAndKeys(actor.organizationId, { excludeExpenseId: expense.id }),
          this.getApprovalPolicy(actor.organizationId),
        ]);
        const match = await this.agent.match({
          expected: {
            code: updated.code,
            expectedSubtotalVnd: updated.expectedSubtotalVnd,
            expectedVatVnd: updated.expectedVatVnd,
            expectedTotalVnd: updated.expectedTotalVnd,
            vendorTaxCode: updated.vendorTaxCode ?? '',
            buyerTaxCode,
            currency: updated.currency,
          },
          extracted: effective,
          tolerancePct: policy.tolerancePct,
          toleranceVnd: policy.toleranceVnd,
          runFraudShield: true,
          sha256: activeInvoice.sha256,
          existingDocHashes: existing.hashes,
          existingInvoiceKeys: existing.invoiceKeys,
          hasDigitalSignature: activeInvoice.hasDigitalSignature ?? null,
          watchlistTaxCodes: watchlist,
        });
        await this.repo.updateInvoice(actor.organizationId, activeInvoice.id, {
          matchStatus: match.matchStatus,
          mismatchReasons: match.mismatchReasons,
          fraudFindings: match.fraudFindings,
        });
        if (updated.status !== 'processing') {
          updated =
            (await this.repo.updateExpense(actor.organizationId, expense.id, {
              status: match.matchStatus === 'matched' ? 'matched' : 'mismatch',
            })) ?? updated;
        }
      }
    }

    await this.recordAudit(actor, 'expense.updated', 'expense', expense.id, {
      expectedTotalVnd: updated.expectedTotalVnd,
      amountsChanged,
    });
    return toExpenseRecord(updated);
  }

  private ensureCanUploadInvoice(expense: ExpenseEntity): void {
    if (
      expense.status === 'approved' ||
      expense.status === 'proposed' ||
      expense.status === 'cancelled'
    ) {
      throw new BusinessError('STATE_CONFLICT', {
        message: 'Hồ sơ đang chờ phê duyệt, đã phê duyệt hoặc đã hủy — không thể tải thêm phiên bản hóa đơn.',
      });
    }
  }

  async presignUpload(
    actor: ExpensesPrincipal,
    expenseId: string,
    input: { filename: string; mimeType: string; byteSize: number },
  ) {
    this.enforceRateLimit('upload', `${actor.organizationId}:${actor.id}`, 30, 60_000);
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    this.ensureCanAccessExpense(actor, expense);
    this.ensureCanUploadInvoice(expense);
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
    this.enforceRateLimit('upload', `${actor.organizationId}:${actor.id}`, 30, 60_000);
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    this.ensureCanAccessExpense(actor, expense);
    this.ensureCanUploadInvoice(expense);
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

    // Verify the uploaded object exists, fits within size cap, matches magic bytes, and compute server-side SHA-256
    if (this.storage.headObject) {
      const head = await this.storage.headObject(input.storageKey, 's3');
      if (!head.exists || head.byteSize <= 0 || head.byteSize > 25 * 1024 * 1024) {
        throw new BusinessError('VALIDATION_FAILED', {
          message: 'Không tìm thấy tệp trên lưu trữ hoặc kích thước tệp không hợp lệ.',
        });
      }
    }
    let realByteSize = input.byteSize;
    let realSha256 = normalizedSha256;
    try {
      const storedBytes = await this.storage.getObject(input.storageKey, 's3');
      if (storedBytes.byteLength <= 0 || storedBytes.byteLength > 25 * 1024 * 1024) {
        throw new BusinessError('VALIDATION_FAILED');
      }
      if (!validateMagicBytes(mimeType, storedBytes)) {
        throw new BusinessError('VALIDATION_FAILED', {
          message: 'Nội dung tệp không khớp định dạng XML/PDF/JPG/PNG hợp lệ.',
        });
      }
      realByteSize = storedBytes.byteLength;
      realSha256 = createHash('sha256').update(storedBytes).digest('hex');
    } catch (err) {
      if (err instanceof BusinessError) throw err;
      throw new BusinessError('NOT_FOUND');
    }

    const invoice = await this.repo.createInvoiceVersion({
      organizationId: actor.organizationId,
      expenseId,
      filename: input.filename,
      mimeType,
      byteSize: realByteSize,
      sha256: realSha256,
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
    this.enforceRateLimit('upload', `${actor.organizationId}:${actor.id}`, 30, 60_000);
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    this.ensureCanAccessExpense(actor, expense);
    this.ensureCanUploadInvoice(expense);
    const mimeType = inferAllowedExpenseMimeType(file.originalname, file.mimetype);
    if (!mimeType) {
      throw new BusinessError('VALIDATION_FAILED');
    }
    if (!validateMagicBytes(mimeType, file.buffer)) {
      throw new BusinessError('VALIDATION_FAILED', {
        message: 'Nội dung tệp không khớp định dạng XML/PDF/JPG/PNG hợp lệ.',
      });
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
    if (job.status === 'completed') return;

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

        const [buyerTaxCode, watchlist, existing, policy] = await Promise.all([
          this.repo.getOrganizationTaxCode(organizationId),
          this.repo.listWatchlistTaxCodes(organizationId),
          this.repo.listExistingHashesAndKeys(organizationId, { excludeExpenseId: expense.id }),
          this.getApprovalPolicy(organizationId),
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
          tolerancePct: policy.tolerancePct,
          toleranceVnd: policy.toleranceVnd,
          runFraudShield: true,
          sha256: invoice.sha256,
          existingDocHashes: existing.hashes,
          existingInvoiceKeys: existing.invoiceKeys,
          hasDigitalSignature: extracted.hasDigitalSignature,
          watchlistTaxCodes: watchlist,
        });

        await this.repo.updateInvoice(organizationId, invoice.id, {
          extractedFields: extracted.fields,
          templateCode: extracted.templateCode ?? null,
          taxAuthorityCode: extracted.taxAuthorityCode ?? null,
          sellerBankAccount: extracted.sellerBankAccount ?? null,
          sellerBankName: extracted.sellerBankName ?? null,
          hasDigitalSignature: extracted.hasDigitalSignature,
          signatureValid: extracted.signatureValid ?? null,
          signatureDetails: extracted.signatureDetails ?? null,
          lineItems: extracted.lineItems ?? [],
          fieldConfidences: extracted.fieldConfidences ?? {},
          extractionProvider: extracted.provider,
          matchStatus: match.matchStatus,
          mismatchReasons: match.mismatchReasons,
          fraudFindings: match.fraudFindings,
        });
        const latestExpense = await this.repo.getExpense(organizationId, expense.id);
        if (
          latestExpense &&
          latestExpense.activeInvoiceId === invoice.id &&
          latestExpense.status !== 'approved' &&
          latestExpense.status !== 'cancelled'
        ) {
          await this.repo.updateExpense(organizationId, expense.id, {
            status: match.matchStatus === 'matched' ? 'matched' : 'mismatch',
          });
        }
        await this.repo.updateJob(organizationId, jobId, {
          status: 'completed',
          lastError: null,
          lockedUntil: null,
          lockedBy: null,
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
      lockedUntil: null,
      lockedBy: null,
      finishedAt: new Date(),
    });
    const latestExpense = await this.repo.getExpense(organizationId, expense.id);
    if (
      latestExpense &&
      latestExpense.activeInvoiceId === invoice.id &&
      latestExpense.status !== 'approved' &&
      latestExpense.status !== 'cancelled'
    ) {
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
      attempts: 0,
      lockedUntil: null,
      lockedBy: null,
      lastError: null,
      finishedAt: null,
    });
    return updated ? toJobRecord(updated) : toJobRecord(job);
  }

  async editInvoiceFields(
    actor: ExpensesPrincipal,
    expenseId: string,
    invoiceId: string,
    input: EditExpenseInvoiceFieldsInput,
  ) {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    const invoice = await this.repo.getInvoice(actor.organizationId, expenseId, invoiceId);
    if (!expense || !invoice) throw new BusinessError('NOT_FOUND');
    if (expense.status === 'approved' || expense.status === 'cancelled') {
      throw new BusinessError('STATE_CONFLICT');
    }
    if (!invoice.isActive || (expense.activeInvoiceId && expense.activeInvoiceId !== invoice.id)) {
      throw new BusinessError('STATE_CONFLICT');
    }

    const { overrideReason, ...edits } = input;
    const beforeEffective = mergeExtractedFields(invoice.extractedFields, invoice.editedFields);
    const mergedEdited: Partial<InvoiceExtractedFields> = {
      ...(invoice.editedFields ?? {}),
      ...edits,
    };
    const effective = mergeExtractedFields(invoice.extractedFields, mergedEdited);

    const changes: Record<string, { before: unknown; after: unknown }> = {};
    for (const key of Object.keys(edits) as Array<keyof InvoiceExtractedFields>) {
      if (edits[key] !== undefined && beforeEffective[key] !== effective[key]) {
        changes[key] = { before: beforeEffective[key], after: effective[key] };
      }
    }

    const nextOverrideHistory: InvoiceOverrideRecord[] =
      Object.keys(changes).length > 0
        ? [
            ...(invoice.overrideHistory ?? []),
            {
              at: new Date().toISOString(),
              actorId: actor.id,
              actorRole: actor.role,
              reason: (overrideReason ?? '').trim(),
              changes,
            },
          ]
        : (invoice.overrideHistory ?? []);

    const [buyerTaxCode, watchlist, existing, policy] = await Promise.all([
      this.repo.getOrganizationTaxCode(actor.organizationId),
      this.repo.listWatchlistTaxCodes(actor.organizationId),
      this.repo.listExistingHashesAndKeys(actor.organizationId, { excludeExpenseId: expense.id }),
      this.getApprovalPolicy(actor.organizationId),
    ]);

    const docType = inferExpenseDocType(invoice.filename, invoice.mimeType);
    const hasMissingSigFinding = invoice.fraudFindings.some(f => f.code === 'MISSING_DIGITAL_SIGNATURE');
    const hasDigitalSignature =
      invoice.hasDigitalSignature !== undefined && invoice.hasDigitalSignature !== null
        ? invoice.hasDigitalSignature
        : hasMissingSigFinding
          ? false
          : docType === 'invoice_xml'
            ? true
            : null;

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
      tolerancePct: policy.tolerancePct,
      toleranceVnd: policy.toleranceVnd,
      runFraudShield: true,
      sha256: invoice.sha256,
      existingDocHashes: existing.hashes,
      existingInvoiceKeys: existing.invoiceKeys,
      hasDigitalSignature,
      watchlistTaxCodes: watchlist,
    });

    const updatedInvoice = await this.repo.updateInvoice(actor.organizationId, invoice.id, {
      editedFields: mergedEdited,
      overrideHistory: nextOverrideHistory,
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
      editedKeys: Object.keys(changes),
      changes,
      overrideReason: (overrideReason ?? '').trim() || undefined,
    });

    return {
      expense: updatedExpense ? toExpenseRecord(updatedExpense) : toExpenseRecord(expense),
      invoice: updatedInvoice ? toInvoiceRecord(updatedInvoice) : toInvoiceRecord(invoice),
    };
  }

  async proposeExpense(actor: ExpensesPrincipal, expenseId: string, input?: ProposeExpenseInput) {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    if (!['matched', 'mismatch', 'rejected'].includes(expense.status)) {
      throw new BusinessError('STATE_CONFLICT');
    }

    const note = input?.note?.trim() || null;
    const updated = await this.repo.updateExpense(actor.organizationId, expenseId, {
      status: 'proposed',
      proposedBy: actor.id,
      proposedAt: new Date(),
      proposalNote: note,
    });
    if (!updated) throw new BusinessError('NOT_FOUND');
    await this.recordAudit(actor, 'expense.proposed', 'expense', expense.id, {
      code: expense.code,
      ...(note ? { note } : {}),
    });

    // Notify Admins immediately so proposed expenses don't sit unseen
    const staff = await this.repo.listStaffRecipients(actor.organizationId);
    const admins = staff.filter(m => m.role === 'admin' && m.id !== actor.id);
    for (const adminUser of admins) {
      await this.notifyUser({
        organizationId: actor.organizationId,
        recipientUserId: adminUser.id,
        recipientEmail: adminUser.email,
        type: 'EXPENSE_PROPOSED',
        title: `Đề xuất phê duyệt chi phí: ${expense.code}`,
        body: `${actor.fullName} vừa đề xuất phê duyệt "${expense.title}" (${expense.expectedTotalVnd.toLocaleString('vi-VN')} ${expense.currency}).${note ? ` Ghi chú: ${note}` : ''}`,
        linkPath: `#expenses/${expense.id}`,
        metadata: {
          expenseId: expense.id,
          code: expense.code,
          proposedBy: actor.id,
          priority: 'important',
          important: true,
        },
      });
    }

    return toExpenseRecord(updated);
  }

  async requestReupload(actor: ExpensesPrincipal, expenseId: string, input: RequestReuploadInput) {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const reason = input.reason.trim();
    if (reason.length < 3) {
      throw new BusinessError('VALIDATION_FAILED', {
        message: 'Vui lòng nhập lý do yêu cầu nộp lại hóa đơn (tối thiểu 3 ký tự).',
      });
    }
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    if (!['matched', 'mismatch', 'proposed', 'failed'].includes(expense.status)) {
      throw new BusinessError('STATE_CONFLICT');
    }

    const updated = await this.repo.updateExpense(actor.organizationId, expenseId, {
      status: 'rejected',
      decidedBy: actor.id,
      decisionReason: reason,
      decidedAt: new Date(),
    });
    if (!updated) throw new BusinessError('NOT_FOUND');

    await this.recordAudit(actor, 'expense.reupload_requested', 'expense', expense.id, {
      code: expense.code,
      reason,
    });

    const vendorUsers = await this.repo.listRecipientsByVendor(actor.organizationId, expense.vendorId);
    for (const user of vendorUsers) {
      await this.notifyUser({
        organizationId: actor.organizationId,
        recipientUserId: user.id,
        recipientEmail: user.email,
        type: 'REUPLOAD_REQUESTED',
        title: `Yêu cầu nộp lại hóa đơn: ${expense.code}`,
        body: `${actor.fullName} yêu cầu nộp lại hóa đơn cho "${expense.title}". Lý do: ${reason}`,
        linkPath: `#expenses/${expense.id}`,
        metadata: { expenseId: expense.id, code: expense.code, reason, priority: 'important', important: true },
      });
    }

    return toExpenseRecord(updated);
  }

  async decideExpense(actor: ExpensesPrincipal, expenseId: string, input: ExpenseDecisionInput) {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const [expense, policy] = await Promise.all([
      this.repo.getExpense(actor.organizationId, expenseId),
      this.getApprovalPolicy(actor.organizationId),
    ]);
    if (!expense) throw new BusinessError('NOT_FOUND');

    const activeInvoice = expense.activeInvoiceId
      ? await this.repo.getInvoice(actor.organizationId, expense.id, expense.activeInvoiceId)
      : undefined;

    if (actor.role === 'accountant') {
      const eligibleForSelfApprove =
        input.decision === 'approved' &&
        policy.accountantSelfApproveMaxVnd > 0 &&
        expense.expectedTotalVnd <= policy.accountantSelfApproveMaxVnd &&
        expense.status === 'matched' &&
        activeInvoice?.matchStatus === 'matched' &&
        (activeInvoice?.fraudFindings.length ?? 0) === 0;
      if (!eligibleForSelfApprove) {
        throw new BusinessError('FORBIDDEN', {
          message: 'Kế toán chỉ có thể tự phê duyệt các hồ sơ khớp sạch dưới hạn mức tự duyệt doanh nghiệp.',
        });
      }
    }

    if (
      policy.enforceSeparationOfDuties &&
      input.decision === 'approved' &&
      expense.proposedBy &&
      expense.proposedBy === actor.id
    ) {
      throw new BusinessError('FORBIDDEN', {
        message: 'Chính sách phân tách nhiệm vụ (SoD) không cho phép người đề xuất tự phê duyệt khoản chi này.',
      });
    }

    const allowedStatuses =
      input.decision === 'approved'
        ? ['matched', 'mismatch', 'proposed']
        : ['matched', 'mismatch', 'proposed', 'failed'];
    if (!allowedStatuses.includes(expense.status)) {
      throw new BusinessError('STATE_CONFLICT');
    }

    const trimmedReason = (input.reason ?? '').trim();
    if (input.decision === 'rejected' && trimmedReason.length < 3) {
      throw new BusinessError('VALIDATION_FAILED', {
        message: 'Vui lòng nhập lý do từ chối (tối thiểu 3 ký tự) để thông báo cho nhà cung cấp.',
      });
    }

    if (input.decision === 'approved') {
      const hasRiskOrMismatch =
        expense.status === 'mismatch' ||
        activeInvoice?.matchStatus === 'mismatch' ||
        (activeInvoice?.fraudFindings.length ?? 0) > 0;
      if (hasRiskOrMismatch && trimmedReason.length < 3) {
        throw new BusinessError('VALIDATION_FAILED', {
          message: 'Hồ sơ có sai lệch hoặc cảnh báo Fraud Shield — bắt buộc nhập lý do phê duyệt (tối thiểu 3 ký tự).',
        });
      }
    }

    const updated = await this.repo.updateExpense(actor.organizationId, expenseId, {
      status: input.decision,
      decidedBy: actor.id,
      decisionReason: trimmedReason || null,
      decidedAt: new Date(),
    });
    if (!updated) throw new BusinessError('NOT_FOUND');

    await this.recordAudit(actor, `expense.${input.decision}`, 'expense', expense.id, {
      code: expense.code,
      reason: trimmedReason,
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
            : `Khoản chi phí "${expense.title}" (${expense.code}) bị từ chối.${trimmedReason ? ` Lý do: ${trimmedReason}` : ''} Bạn có thể tải lại hóa đơn mới.`,
        linkPath: `#expenses/${expense.id}`,
        metadata: { expenseId: expense.id, decision: input.decision, reason: trimmedReason, priority: 'important', important: true },
      });
    }

    // Also notify the proposing Accountant when Admin decides
    if (expense.proposedBy && expense.proposedBy !== actor.id) {
      const staff = await this.repo.listStaffRecipients(actor.organizationId);
      const proposer = staff.find(m => m.id === expense.proposedBy);
      if (proposer) {
        await this.notifyUser({
          organizationId: actor.organizationId,
          recipientUserId: proposer.id,
          recipientEmail: proposer.email,
          type: 'EXPENSE_DECIDED',
          title: `Quản trị viên đã ${input.decision === 'approved' ? 'phê duyệt' : 'từ chối'}: ${expense.code}`,
          body: `Hồ sơ "${expense.title}" bạn đề xuất đã được ${input.decision === 'approved' ? 'phê duyệt' : 'từ chối'}.${trimmedReason ? ` Ghi chú: ${trimmedReason}` : ''}`,
          linkPath: `#expenses/${expense.id}`,
          metadata: { expenseId: expense.id, decision: input.decision, reason: trimmedReason, priority: 'important', important: true },
        });
      }
    }

    return toExpenseRecord(updated);
  }

  async batchProposeExpenses(
    actor: ExpensesPrincipal,
    input: BatchExpenseActionInput,
  ): Promise<BatchExpenseActionResult> {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const succeededIds: string[] = [];
    const failed: BatchExpenseActionResult['failed'] = [];
    const seen = new Set<string>();
    for (const expenseId of input.expenseIds) {
      if (seen.has(expenseId)) continue;
      seen.add(expenseId);
      const exp = await this.repo.getExpense(actor.organizationId, expenseId);
      const code = exp?.code ?? expenseId.slice(0, 8);
      try {
        await this.proposeExpense(actor, expenseId, input.note ? { note: input.note } : undefined);
        succeededIds.push(expenseId);
      } catch (err) {
        const message =
          err instanceof BusinessError
            ? err.message
            : 'Không thể đề xuất phê duyệt hồ sơ này.';
        failed.push({ expenseId, code, reason: message });
      }
    }
    return { succeededIds, failed };
  }

  async batchApproveExpenses(
    actor: ExpensesPrincipal,
    input: BatchExpenseActionInput,
  ): Promise<BatchExpenseActionResult> {
    if (actor.role === 'vendor') throw new BusinessError('FORBIDDEN');
    const succeededIds: string[] = [];
    const failed: BatchExpenseActionResult['failed'] = [];
    const seen = new Set<string>();
    for (const expenseId of input.expenseIds) {
      if (seen.has(expenseId)) continue;
      seen.add(expenseId);
      const exp = await this.repo.getExpense(actor.organizationId, expenseId);
      const code = exp?.code ?? expenseId.slice(0, 8);
      try {
        await this.decideExpense(actor, expenseId, {
          decision: 'approved',
          reason: input.reason ?? '',
        });
        succeededIds.push(expenseId);
      } catch (err) {
        const message =
          err instanceof BusinessError
            ? err.message
            : 'Không thể phê duyệt hồ sơ này.';
        failed.push({ expenseId, code, reason: message });
      }
    }
    return { succeededIds, failed };
  }

  async reopenExpense(actor: ExpensesPrincipal, expenseId: string, input: ReopenExpenseInput) {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const reason = input.reason.trim();
    if (reason.length < 3) {
      throw new BusinessError('VALIDATION_FAILED', {
        message: 'Bắt buộc nhập lý do mở lại hồ sơ đã phê duyệt (tối thiểu 3 ký tự).',
      });
    }
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    if (expense.status !== 'approved') throw new BusinessError('STATE_CONFLICT');

    const activeInvoice = expense.activeInvoiceId
      ? await this.repo.getInvoice(actor.organizationId, expense.id, expense.activeInvoiceId)
      : undefined;
    const restoredStatus =
      activeInvoice?.matchStatus === 'matched'
        ? 'matched'
        : activeInvoice?.matchStatus === 'mismatch'
          ? 'mismatch'
          : 'assigned';

    const updated = await this.repo.updateExpense(actor.organizationId, expenseId, {
      status: restoredStatus,
      reopenedAt: new Date(),
      reopenedReason: reason,
    });
    if (!updated) throw new BusinessError('NOT_FOUND');

    await this.recordAudit(actor, 'expense.reopened', 'expense', expense.id, {
      code: expense.code,
      restoredStatus,
      reason,
    });

    const [staff, vendorUsers] = await Promise.all([
      this.repo.listStaffRecipients(actor.organizationId),
      this.repo.listRecipientsByVendor(actor.organizationId, expense.vendorId),
    ]);
    for (const recipient of [...staff, ...vendorUsers]) {
      if (recipient.id === actor.id) continue;
      await this.notifyUser({
        organizationId: actor.organizationId,
        recipientUserId: recipient.id,
        recipientEmail: recipient.email,
        type: 'EXPENSE_REOPENED',
        title: `Đã mở lại hồ sơ chi phí: ${expense.code}`,
        body: `Quản trị viên (${actor.fullName}) vừa mở lại hồ sơ "${expense.title}" để kiểm tra bổ sung. Lý do: ${reason}`,
        linkPath: `#expenses/${expense.id}`,
        metadata: { expenseId: expense.id, code: expense.code, reason, priority: 'important', important: true },
      });
    }

    return toExpenseRecord(updated);
  }

  async cancelExpense(actor: ExpensesPrincipal, expenseId: string, input: CancelExpenseInput) {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const reason = input.reason.trim();
    if (reason.length < 3) {
      throw new BusinessError('VALIDATION_FAILED', {
        message: 'Bắt buộc nhập lý do hủy khoản chi (tối thiểu 3 ký tự).',
      });
    }
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    if (expense.status === 'approved' || expense.status === 'cancelled') {
      throw new BusinessError('STATE_CONFLICT');
    }

    const updated = await this.repo.updateExpense(actor.organizationId, expenseId, {
      status: 'cancelled',
      cancelledAt: new Date(),
      cancelledReason: reason,
    });
    if (!updated) throw new BusinessError('NOT_FOUND');

    await this.recordAudit(actor, 'expense.cancelled', 'expense', expense.id, {
      code: expense.code,
      reason,
    });

    const vendorUsers = await this.repo.listRecipientsByVendor(actor.organizationId, expense.vendorId);
    for (const user of vendorUsers) {
      await this.notifyUser({
        organizationId: actor.organizationId,
        recipientUserId: user.id,
        recipientEmail: user.email,
        type: 'EXPENSE_DECIDED',
        title: `Khoản chi phí ${expense.code} đã bị hủy`,
        body: `Khoản chi phí "${expense.title}" đã được hủy bởi Quản trị viên. Lý do: ${reason}`,
        linkPath: `#expenses/${expense.id}`,
        metadata: { expenseId: expense.id, decision: 'cancelled', reason, priority: 'important', important: true },
      });
    }

    return toExpenseRecord(updated);
  }

  async listComments(actor: ExpensesPrincipal, expenseId: string) {
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    this.ensureCanAccessExpense(actor, expense);
    const items = this.repo.listComments
      ? await this.repo.listComments(actor.organizationId, expenseId)
      : [];
    return items.map(toExpenseCommentRecord);
  }

  async addComment(actor: ExpensesPrincipal, expenseId: string, input: CreateExpenseCommentInput) {
    const expense = await this.repo.getExpense(actor.organizationId, expenseId);
    if (!expense) throw new BusinessError('NOT_FOUND');
    this.ensureCanAccessExpense(actor, expense);
    const bodyText = input.body.trim();
    if (!bodyText) throw new BusinessError('VALIDATION_FAILED');
    if (!this.repo.createComment) throw new BusinessError('STATE_CONFLICT');

    const created = await this.repo.createComment({
      organizationId: actor.organizationId,
      expenseId,
      authorId: actor.id,
      authorName: actor.fullName,
      authorRole: actor.role,
      body: bodyText,
    });

    await this.recordAudit(actor, 'expense.comment_added', 'expense', expense.id, {
      commentId: created.id,
    });

    const recipients =
      actor.role === 'vendor'
        ? await this.repo.listStaffRecipients(actor.organizationId)
        : [
            ...(await this.repo.listRecipientsByVendor(actor.organizationId, expense.vendorId)),
            ...(await this.repo.listStaffRecipients(actor.organizationId)),
          ];

    const seen = new Set<string>([actor.id]);
    for (const member of recipients) {
      if (seen.has(member.id)) continue;
      seen.add(member.id);
      await this.notifyUser({
        organizationId: actor.organizationId,
        recipientUserId: member.id,
        recipientEmail: member.email,
        type: 'COMMENT_ADDED',
        title: `Trao đổi mới trên ${expense.code}`,
        body: `${actor.fullName}: ${bodyText.slice(0, 180)}`,
        linkPath: `#expenses/${expense.id}`,
        metadata: { expenseId: expense.id, commentId: created.id },
      });
    }

    return toExpenseCommentRecord(created);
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
