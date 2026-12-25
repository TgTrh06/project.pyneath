import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import type {
  ApprovalPolicy,
  DemoSampleDescriptor,
  ExpenseMatchStatus,
  ExpenseMismatchReason,
  ExpenseStatus,
  ExtractionJobStatus,
  FraudFlag,
  InvoiceExtractedFields,
  NotificationEmailStatus,
  NotificationType,
} from '@verune/contracts';
import {
  ExpensesService,
  escapeCsvCell,
} from '../src/modules/expenses/application/expenses.service';
import { DemoService } from '../src/modules/expenses/application/demo.service';
import type {
  DocumentStoragePort,
  ExistingHashesExclude,
  ExpenseAgentPort,
  ExpensesPrincipal,
  ExpensesRepository,
  ExtractionQueuePort,
  MailerPort,
  NotificationEventsPort,
  RecipientInfo,
} from '../src/modules/expenses/application/expenses.ports';
import {
  inferAllowedExpenseMimeType,
  mergeExtractedFields,
  safeDownloadMimeType,
  validateMagicBytes,
  type AuditEventEntity,
  type ExpenseCommentEntity,
  type ExpenseEntity,
  type ExpenseInvoiceEntity,
  type ExtractionJobEntity,
  type NotificationEntity,
  type VendorEntity,
  type WatchlistEntryEntity,
} from '../src/modules/expenses/domain/expenses';
import { computeAuditEventHash, GENESIS_PREV_HASH } from '../src/modules/expenses/domain/hash-chain';
import { validateVnMst } from '../src/modules/expenses/domain/mst-validator';
import { HttpExpenseAgentClient } from '../src/modules/expenses/infrastructure/expense-agent-client';
import { parseRespResponse } from '../src/modules/expenses/infrastructure/extraction-queue.service';
import { readApiConfig } from '../src/platform/config/api-config';
import { buildOpenApiSpec } from '../src/platform/openapi/openapi.spec';

class MemoryExpensesRepo implements ExpensesRepository {
  orgTaxCode = '0101234567';
  approvalPolicy: ApprovalPolicy = {
    tolerancePct: 2,
    toleranceVnd: 50000,
    accountantSelfApproveMaxVnd: 0,
    enforceSeparationOfDuties: false,
  };
  vendors: VendorEntity[] = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      organizationId: ORG,
      code: 'NCC-001',
      name: 'Vendor A',
      taxCode: '0312456783',
      email: 'vendor-a@example.com',
      status: 'active',
      createdAt: new Date(),
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      organizationId: ORG,
      code: 'NCC-002',
      name: 'Vendor B',
      taxCode: '0312456784',
      email: 'vendor-b@example.com',
      status: 'active',
      createdAt: new Date(),
    },
  ];
  users: RecipientInfo[] = [
    { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', email: 'admin@verune.local', fullName: 'Admin', role: 'admin', vendorId: null },
    { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', email: 'acc@verune.local', fullName: 'Accountant', role: 'accountant', vendorId: null },
    { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', email: 'va@example.com', fullName: 'Vendor A User', role: 'vendor', vendorId: '11111111-1111-4111-8111-111111111111' },
    { id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', email: 'vb@example.com', fullName: 'Vendor B User', role: 'vendor', vendorId: '22222222-2222-4222-8222-222222222222' },
  ];
  expenses: ExpenseEntity[] = [];
  invoices: ExpenseInvoiceEntity[] = [];
  jobs: ExtractionJobEntity[] = [];
  comments: ExpenseCommentEntity[] = [];
  counters = new Map<string, number>();
  notifications: NotificationEntity[] = [];
  watchlist: WatchlistEntryEntity[] = [
    {
      id: randomUUID(),
      organizationId: ORG,
      taxCode: '0312456783',
      companyName: 'Risky Co',
      riskLevel: 'critical',
      reason: 'Watchlist fixture',
      createdBy: null,
      createdAt: new Date(),
    },
  ];
  audits: AuditEventEntity[] = [];

  async getOrganizationTaxCode() { return this.orgTaxCode; }
  async getOrganizationApprovalPolicy() { return this.approvalPolicy; }
  async nextSequenceCode(orgId: string, scope: string, prefix: string, padWidth = 4) {
    const key = `${orgId}:${scope}`;
    const next = (this.counters.get(key) ?? 0) + 1;
    this.counters.set(key, next);
    return `${prefix}${String(next).padStart(padWidth, '0')}`;
  }
  async getVendor(_orgId: string, vendorId: string) { return this.vendors.find(v => v.id === vendorId); }
  async listVendors(orgId: string) { return this.vendors.filter(v => v.organizationId === orgId); }
  async createVendor(input: Parameters<ExpensesRepository['createVendor']>[0]): Promise<VendorEntity> {
    const row: VendorEntity = { id: randomUUID(), ...input, status: 'active', createdAt: new Date() };
    this.vendors.push(row);
    return row;
  }
  async updateVendor(orgId: string, vendorId: string, patch: Partial<VendorEntity>) {
    const row = this.vendors.find(v => v.organizationId === orgId && v.id === vendorId);
    if (!row) return undefined;
    Object.assign(row, patch);
    return row;
  }

  async listWatchlist(orgId: string) { return this.watchlist.filter(w => w.organizationId === orgId); }
  async listWatchlistTaxCodes(orgId: string) { return this.watchlist.filter(w => w.organizationId === orgId).map(w => w.taxCode); }
  async createWatchlistEntry(input: Parameters<ExpensesRepository['createWatchlistEntry']>[0]): Promise<WatchlistEntryEntity> {
    const row: WatchlistEntryEntity = { id: randomUUID(), ...input, createdAt: new Date() };
    this.watchlist.push(row);
    return row;
  }
  async deleteWatchlistEntry(orgId: string, entryId: string) {
    const idx = this.watchlist.findIndex(w => w.organizationId === orgId && w.id === entryId);
    if (idx < 0) return false;
    this.watchlist.splice(idx, 1);
    return true;
  }

  async appendAuditEvent(input: Parameters<ExpensesRepository['appendAuditEvent']>[0]): Promise<AuditEventEntity> {
    const orgAudits = this.audits.filter(a => a.organizationId === input.organizationId);
    const prev = orgAudits[orgAudits.length - 1];
    const seq = (prev?.seq ?? 0) + 1;
    const prevHash = prev?.eventHash ?? GENESIS_PREV_HASH;
    const createdAt = new Date();
    const eventHash = computeAuditEventHash({
      seq,
      organizationId: input.organizationId,
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      payload: input.payload,
      prevHash,
      createdAtIso: createdAt.toISOString(),
    });
    const row: AuditEventEntity = {
      id: randomUUID(),
      ...input,
      seq,
      prevHash,
      eventHash,
      createdAt,
    };
    this.audits.push(row);
    return row;
  }
  async listAuditEvents(orgId: string, limit = 100, offset = 0) {
    return this.audits
      .filter(a => a.organizationId === orgId)
      .sort((a, b) => b.seq - a.seq)
      .slice(offset, offset + limit)
      .map(ev => {
        const user = ev.actorId ? this.users.find(u => u.id === ev.actorId) : undefined;
        return { ...ev, actorName: user?.fullName ?? null, actorEmail: user?.email ?? null };
      });
  }
  async countAuditEvents(orgId: string) {
    return this.audits.filter(a => a.organizationId === orgId).length;
  }
  async listAllAuditEventsAsc(orgId: string) {
    return this.audits.filter(a => a.organizationId === orgId).sort((a, b) => a.seq - b.seq);
  }

  async listExistingHashesAndKeys(_orgId: string, exclude?: ExistingHashesExclude) {
    const excludeInvoiceId = typeof exclude === 'string' ? exclude : exclude?.excludeInvoiceId;
    const excludeExpenseId = typeof exclude === 'string' ? undefined : exclude?.excludeExpenseId;
    const others = this.invoices.filter(
      i =>
        (!excludeInvoiceId || i.id !== excludeInvoiceId) &&
        (!excludeExpenseId || i.expenseId !== excludeExpenseId),
    );
    return {
      hashes: others.map(i => i.sha256).filter(Boolean),
      invoiceKeys: others
        .map(i => {
          const eff = mergeExtractedFields(i.extractedFields, i.editedFields);
          return eff.sellerTaxCode && eff.invoiceNumber
            ? `${eff.sellerTaxCode}|${eff.invoiceSeries}|${eff.invoiceNumber}`
            : '';
        })
        .filter(Boolean),
    };
  }
  async listRecipientsByVendor(_orgId: string, vendorId: string) {
    return this.users.filter(u => u.vendorId === vendorId);
  }
  async listStaffRecipients() {
    return this.users.filter(u => u.role === 'admin' || u.role === 'accountant');
  }
  async createExpense(input: Parameters<ExpensesRepository['createExpense']>[0]): Promise<ExpenseEntity> {
    const vendor = this.vendors.find(v => v.id === input.vendorId);
    const now = new Date();
    const row: ExpenseEntity = {
      id: randomUUID(),
      ...input,
      vendorName: vendor?.name,
      vendorTaxCode: vendor?.taxCode,
      status: 'assigned',
      activeInvoiceId: null,
      proposedBy: null,
      proposedAt: null,
      decidedBy: null,
      decisionReason: null,
      decidedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.expenses.push(row);
    return row;
  }
  async listExpenses(orgId: string, filter?: { vendorId?: string; status?: ExpenseStatus }) {
    return this.expenses.filter(
      e => e.organizationId === orgId && (!filter?.vendorId || e.vendorId === filter.vendorId) && (!filter?.status || e.status === filter.status),
    );
  }
  async listActiveInvoicesWithFraud(orgId: string) {
    return this.invoices.filter(i => i.organizationId === orgId && i.isActive && i.fraudFindings.length > 0);
  }
  async listAllOrgInvoices(orgId: string) {
    return this.invoices
      .filter(i => i.organizationId === orgId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
  async getExpense(orgId: string, id: string) {
    return this.expenses.find(e => e.organizationId === orgId && e.id === id);
  }
  async updateExpense(orgId: string, id: string, patch: Partial<ExpenseEntity>) {
    const row = this.expenses.find(e => e.organizationId === orgId && e.id === id);
    if (!row) return undefined;
    Object.assign(row, patch, { updatedAt: new Date() });
    return row;
  }
  async createInvoiceVersion(input: Parameters<ExpensesRepository['createInvoiceVersion']>[0]): Promise<ExpenseInvoiceEntity> {
    const existing = this.invoices.filter(i => i.expenseId === input.expenseId);
    for (const prev of existing) prev.isActive = false;
    const now = new Date();
    const row: ExpenseInvoiceEntity = {
      id: randomUUID(),
      ...input,
      version: existing.length + 1,
      isActive: true,
      extractedFields: null,
      editedFields: null,
      matchStatus: 'pending',
      mismatchReasons: [],
      fraudFindings: [],
      extractionProvider: null,
      createdAt: now,
      updatedAt: now,
    };
    this.invoices.push(row);
    return row;
  }
  async listInvoices(orgId: string, expenseId: string) {
    return this.invoices.filter(i => i.organizationId === orgId && i.expenseId === expenseId).sort((a, b) => b.version - a.version);
  }
  async getInvoice(orgId: string, expenseId: string, invoiceId: string) {
    return this.invoices.find(i => i.organizationId === orgId && i.expenseId === expenseId && i.id === invoiceId);
  }
  async updateInvoice(
    orgId: string,
    invoiceId: string,
    patch: Partial<{
      extractedFields: InvoiceExtractedFields | null;
      editedFields: Partial<InvoiceExtractedFields> | null;
      matchStatus: ExpenseMatchStatus;
      mismatchReasons: ExpenseMismatchReason[];
      fraudFindings: FraudFlag[];
      extractionProvider: string | null;
    }>,
  ) {
    const row = this.invoices.find(i => i.organizationId === orgId && i.id === invoiceId);
    if (!row) return undefined;
    Object.assign(row, patch, { updatedAt: new Date() });
    return row;
  }
  async createJob(input: { organizationId: string; expenseId: string; invoiceId: string; maxAttempts?: number }): Promise<ExtractionJobEntity> {
    const now = new Date();
    const row: ExtractionJobEntity = {
      id: randomUUID(),
      organizationId: input.organizationId,
      expenseId: input.expenseId,
      invoiceId: input.invoiceId,
      queueJobId: null,
      status: 'queued',
      attempts: 0,
      maxAttempts: input.maxAttempts ?? 3,
      lastError: null,
      startedAt: null,
      finishedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.jobs.push(row);
    return row;
  }
  async listJobs(orgId: string, expenseId: string) {
    return this.jobs.filter(j => j.organizationId === orgId && j.expenseId === expenseId);
  }
  async getJob(orgId: string, expenseId: string, jobId: string) {
    return this.jobs.find(j => j.organizationId === orgId && j.expenseId === expenseId && j.id === jobId);
  }
  async updateJob(
    orgId: string,
    jobId: string,
    patch: Partial<{
      queueJobId: string | null;
      status: ExtractionJobStatus;
      attempts: number;
      lastError: string | null;
      startedAt: Date | null;
      finishedAt: Date | null;
    }>,
  ) {
    const row = this.jobs.find(j => j.organizationId === orgId && j.id === jobId);
    if (!row) return undefined;
    Object.assign(row, patch, { updatedAt: new Date() });
    return row;
  }
  async listComments(orgId: string, expenseId: string) {
    return this.comments.filter(c => c.organizationId === orgId && c.expenseId === expenseId);
  }
  async createComment(input: {
    organizationId: string;
    expenseId: string;
    authorId: string | null;
    authorName: string;
    authorRole: string;
    body: string;
  }): Promise<ExpenseCommentEntity> {
    const row: ExpenseCommentEntity = { id: randomUUID(), ...input, createdAt: new Date() };
    this.comments.push(row);
    return row;
  }
  async createNotification(input: {
    organizationId: string;
    recipientUserId: string;
    type: NotificationType;
    title: string;
    body: string;
    linkPath: string;
    metadata?: Record<string, unknown>;
    emailStatus?: NotificationEmailStatus;
    emailError?: string | null;
  }): Promise<NotificationEntity> {
    const row: NotificationEntity = {
      id: randomUUID(),
      organizationId: input.organizationId,
      recipientUserId: input.recipientUserId,
      type: input.type,
      title: input.title,
      body: input.body,
      linkPath: input.linkPath,
      metadata: input.metadata ?? {},
      readAt: null,
      emailStatus: input.emailStatus ?? 'pending',
      emailError: input.emailError ?? null,
      createdAt: new Date(),
    };
    this.notifications.push(row);
    return row;
  }
  async updateNotificationEmailStatus(id: string, emailStatus: NotificationEmailStatus, emailError?: string | null) {
    const row = this.notifications.find(n => n.id === id);
    if (row) {
      row.emailStatus = emailStatus;
      row.emailError = emailError ?? null;
    }
  }
  async listNotifications(orgId: string, userId: string) {
    return this.notifications.filter(n => n.organizationId === orgId && n.recipientUserId === userId);
  }
  async countUnreadNotifications(orgId: string, userId: string) {
    return this.notifications.filter(n => n.organizationId === orgId && n.recipientUserId === userId && !n.readAt).length;
  }
  async markNotificationRead(orgId: string, userId: string, id: string) {
    const row = this.notifications.find(n => n.organizationId === orgId && n.recipientUserId === userId && n.id === id);
    if (!row) return false;
    row.readAt = new Date();
    return true;
  }
  async markAllNotificationsRead(orgId: string, userId: string) {
    const list = this.notifications.filter(n => n.organizationId === orgId && n.recipientUserId === userId && !n.readAt);
    for (const n of list) n.readAt = new Date();
    return list.length;
  }
}

const ORG = '00000000-0000-4000-8000-000000000001';
const admin: ExpensesPrincipal = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', email: 'admin@verune.local', fullName: 'Admin', role: 'admin', organizationId: ORG, organizationName: 'Verune Corp', vendorId: null };
const accountant: ExpensesPrincipal = { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', email: 'acc@verune.local', fullName: 'Accountant', role: 'accountant', organizationId: ORG, organizationName: 'Verune Corp', vendorId: null };
const vendorA: ExpensesPrincipal = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', email: 'va@example.com', fullName: 'Vendor A', role: 'vendor', organizationId: ORG, organizationName: 'Verune Corp', vendorId: '11111111-1111-4111-8111-111111111111' };
const vendorB: ExpensesPrincipal = { id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', email: 'vb@example.com', fullName: 'Vendor B', role: 'vendor', organizationId: ORG, organizationName: 'Verune Corp', vendorId: '22222222-2222-4222-8222-222222222222' };

const DEMO_SAMPLE: DemoSampleDescriptor = {
  id: 'SAMPLE_CLEAN_XML',
  titleVi: 'Hóa đơn XML chuẩn',
  subtitleVi: 'Khớp toàn bộ 8 trường',
  category: 'clean',
  filename: 'sample-clean.xml',
  mimeType: 'application/xml',
  expectedSubtotalVnd: 10000000,
  expectedVatVnd: 1000000,
  expectedTotalVnd: 11000000,
  vendorTaxCode: '0312456782',
  buyerTaxCode: '0101234567',
};

function makeHarness(failExtractTimes = 0) {
  const repo = new MemoryExpensesRepo();
  const files = new Map<string, Buffer>();
  const mails: Array<{ to: string; subject: string }> = [];
  const published: NotificationEntity[] = [];
  let extractCalls = 0;
  let lastFraudFlag = false;

  const storage: DocumentStoragePort = {
    async putObject(input) {
      const storageKey = `${input.organizationId}/${input.scope}/${input.filename}`;
      files.set(storageKey, input.content);
      return { storageKey, storageBackend: 'local', sha256: 'abc123', byteSize: input.content.byteLength };
    },
    async getObject(storageKey) {
      const buf = files.get(storageKey);
      if (!buf) throw new Error('missing file');
      return buf;
    },
    presignPutObject: () => null,
  };

  const agent: ExpenseAgentPort = {
    async extract() {
      extractCalls += 1;
      if (extractCalls <= failExtractTimes) throw new Error(`Transient OCR error #${extractCalls}`);
      return {
        provider: 'mock_xml',
        hasDigitalSignature: true,
        fields: {
          invoiceNumber: 'INV-001',
          invoiceSeries: '1C26TVR',
          issueDate: '2026-12-24',
          sellerTaxCode: '0312456783',
          buyerTaxCode: '0101234567',
          subtotalVnd: 10000000,
          vatAmountVnd: 1000000,
          totalVnd: 12000000,
        },
      };
    },
    async match(input) {
      lastFraudFlag = input.runFraudShield;
      const delta = input.extracted.totalVnd - input.expected.expectedTotalVnd;
      const mismatch = Math.abs(delta) > 50000;
      return {
        matchStatus: mismatch ? 'mismatch' : 'matched',
        mismatchReasons: mismatch
          ? [{ code: 'TOTAL_MISMATCH', field: 'totalVnd', expected: input.expected.expectedTotalVnd, actual: input.extracted.totalVnd, deltaVnd: delta, messageVi: 'Tổng tiền lệch' }]
          : [],
        fraudFindings: input.runFraudShield
          ? [{ code: 'MST_WATCHLIST_HIT', severity: 'critical', titleVi: 'Watchlist', detailVi: 'Hit', evidence: {} }]
          : [],
        withinTolerance: !mismatch,
        deltaTotalVnd: delta,
      };
    },
    async listDemoSamples() {
      return [DEMO_SAMPLE];
    },
    async downloadDemoSample(id) {
      if (id !== DEMO_SAMPLE.id) return undefined;
      return { filename: DEMO_SAMPLE.filename, mimeType: DEMO_SAMPLE.mimeType, content: Buffer.from('<HDon/>') };
    },
  };

  const queuedPayloads: Array<{ organizationId: string; expenseId: string; invoiceId: string; jobId: string }> = [];
  const queue: ExtractionQueuePort = {
    async enqueue(payload) {
      queuedPayloads.push(payload);
      return `local:q_${queuedPayloads.length}`;
    },
  };

  const mailer: MailerPort = {
    async send(input) {
      mails.push({ to: input.to, subject: input.subject });
      return { status: 'sent' };
    },
  };

  const events: NotificationEventsPort = {
    publish(_userId, n) { published.push(n); },
    subscribe() { return () => undefined; },
  };

  const service = new ExpensesService(repo, storage, agent, queue, mailer, events, { retryBaseMs: 0 });
  const createdOrgs: Array<{ organizationId: string; organizationName: string; taxCode: string }> = [];
  const createdUsers: Array<{ email: string; role: string; organizationId: string; vendorId: string | null }> = [];
  const demo = new DemoService(
    agent,
    {
      demoMode: true,
      adminEmail: 'admin@verune.vn',
      adminPassword: 'VeruneAdmin@2026',
    },
    {
      repo,
      storage,
      uow: { run: async work => work({} as never) },
      sandboxRateLimitMax: 2,
      accounts: {
        findPrimaryOrganization: async () => createdOrgs[0],
        createOrganization: async input => {
          const org = { organizationId: randomUUID(), organizationName: input.organizationName, taxCode: input.taxCode };
          createdOrgs.push(org);
          return org;
        },
        createUserInTransaction: async input => {
          createdUsers.push({ email: input.email, role: input.role, organizationId: input.organizationId, vendorId: input.vendorId });
          return {
            id: randomUUID(),
            email: input.email,
            fullName: input.fullName,
            role: input.role,
            organizationId: input.organizationId,
            organizationName: 'Demo Org',
            vendorId: input.vendorId,
          };
        },
        findAccountByEmail: async () => undefined,
        listAccountsByIds: async () => [],
        listAccountsByRole: async () => [],
      },
    },
  );

  return { repo, storage, service, demo, queuedPayloads, mails, published, createdOrgs, createdUsers, getLastFraudFlag: () => lastFraudFlag };
}

describe('Single-Enterprise Expenses, Fraud Shield, SHA-256 Audit Chain & Demo Sandbox', () => {
  it('enforces RBAC isolation, always-on Fraud Shield, SHA-256 audit hash chain, and full approval workflow', async () => {
    const h = makeHarness();
    const created = await h.service.createExpense(accountant, {
      vendorId: vendorA.vendorId!,
      code: 'EXP-2026-0001',
      title: 'Văn phòng phẩm Q4',
      description: 'Test',
      currency: 'VND',
      expectedSubtotalVnd: 10000000,
      expectedVatVnd: 1000000,
    });
    assert.equal(created.status, 'assigned');
    assert.equal(created.expectedTotalVnd, 11000000);
    const initialSummary = await h.service.getDashboardSummary(admin);
    assert.equal(initialSummary.awaitingInvoiceExpenses.length, 1);
    assert.equal(initialSummary.awaitingInvoiceExpenses[0].id, created.id);

    // Vendor A sees expense; Vendor B does not
    assert.equal((await h.service.listExpenses(vendorA)).length, 1);
    assert.equal((await h.service.listExpenses(vendorB)).length, 0);
    await assert.rejects(() => h.service.getExpenseDetail(vendorB, created.id));
    await assert.rejects(() => h.service.createExpense(vendorA, {
      vendorId: vendorA.vendorId!,
      title: 'Nope',
      description: '',
      currency: 'VND',
      expectedSubtotalVnd: 100,
      expectedVatVnd: 10,
    }));

    assert.ok(h.repo.notifications.some(n => n.type === 'EXPENSE_ASSIGNED' && n.recipientUserId === vendorA.id));

    // Upload v1 by Vendor -> queued job + immediate INVOICE_UPLOADED priority notification to Admin & Accountant
    const up1 = await h.service.uploadMultipartInvoice(vendorA, created.id, {
      originalname: 'inv-v1.xml',
      mimetype: 'application/xml',
      size: 10,
      buffer: Buffer.from('<HDon/>'),
    });
    assert.equal(up1.invoice.version, 1);
    assert.equal(h.queuedPayloads.length, 1);
    assert.ok(
      h.repo.notifications.some(
        n =>
          n.type === 'INVOICE_UPLOADED' &&
          n.recipientUserId === admin.id &&
          n.metadata?.priority === 'important',
      ),
    );
    assert.ok(
      h.repo.notifications.some(
        n =>
          n.type === 'INVOICE_UPLOADED' &&
          n.recipientUserId === accountant.id &&
          n.metadata?.priority === 'important',
      ),
    );

    // Process async job -> mismatch + Fraud Shield ALWAYS ON
    await h.service.processExtractionJob(h.queuedPayloads[0]);
    assert.equal(h.getLastFraudFlag(), true);
    const detail1 = await h.service.getExpenseDetail(admin, created.id);
    assert.equal(detail1.expense.status, 'mismatch');
    assert.equal(detail1.activeInvoice?.matchStatus, 'mismatch');
    assert.equal(detail1.activeInvoice?.fraudFindings.length, 1);
    assert.ok(h.repo.notifications.some(n => n.type === 'EXTRACTION_COMPLETED'));
    assert.ok(h.repo.audits.length >= 2);

    // Dashboard summary reflects Buyer AP cash-outflow metrics, fraud blocked exposure, VAT & vendor payables
    const summary = await h.service.getDashboardSummary(admin);
    assert.equal(summary.totalExpenses, 1);
    assert.equal(summary.fraudAlertCount, 1);
    assert.equal(summary.fraudBlockedTotalVnd, 11000000);
    assert.equal(summary.pendingReviewTotalVnd, 11000000);
    assert.equal(summary.approvedVatVnd, 0);
    assert.equal(summary.expectedVatTotalVnd, 1000000);
    assert.equal(summary.activityDays.length, 84);
    assert.equal(summary.pipelineStages.length, 5);
    assert.equal(summary.pipelineStages.find(s => s.key === 'attention')?.count, 1);
    assert.equal(summary.topVendors.length, 1);
    assert.equal(summary.topVendors[0].vendorName, 'Vendor A');
    assert.equal(summary.topVendors[0].approvedVnd, 0);
    assert.equal(summary.topVendors[0].outstandingVnd, 11000000);
    assert.equal(summary.pendingTotalVnd, 11000000);
    assert.equal(summary.approvedTotalVnd, 0);
    assert.equal(summary.awaitingInvoiceExpenses.length, 0);

    // Accountant edits totalVnd -> re-match becomes matched + overrideHistory recorded
    const edited = await h.service.editInvoiceFields(accountant, created.id, up1.invoice.id, {
      totalVnd: 11000000,
      overrideReason: 'Xác nhận tổng khớp hợp đồng',
    });
    assert.equal(edited.expense.status, 'matched');
    assert.equal(edited.invoice.matchStatus, 'matched');
    assert.equal(edited.invoice.overrideHistory.length, 1);
    assert.equal(edited.invoice.overrideHistory[0].reason, 'Xác nhận tổng khớp hợp đồng');

    // Accountant proposes with note -> Admin gets EXPENSE_PROPOSED notification; uploads blocked while proposed
    const proposed = await h.service.proposeExpense(accountant, created.id, { note: 'Đã kiểm tra đủ chứng từ' });
    assert.equal(proposed.status, 'proposed');
    assert.equal(proposed.proposalNote, 'Đã kiểm tra đủ chứng từ');
    assert.ok(h.repo.notifications.some(n => n.type === 'EXPENSE_PROPOSED' && n.recipientUserId === admin.id));
    await assert.rejects(() =>
      h.service.uploadMultipartInvoice(vendorA, created.id, {
        originalname: 'blocked-while-proposed.xml',
        mimetype: 'application/xml',
        size: 10,
        buffer: Buffer.from('<HDon/>'),
      }),
    );

    await assert.rejects(() => h.service.decideExpense(accountant, created.id, { decision: 'approved', reason: 'Nope' }));
    // Empty reject reason must fail validation
    await assert.rejects(() => h.service.decideExpense(admin, created.id, { decision: 'rejected', reason: '' }));
    const rejected = await h.service.decideExpense(admin, created.id, { decision: 'rejected', reason: 'Thiếu chữ ký' });
    assert.equal(rejected.status, 'rejected');
    assert.ok(h.repo.notifications.some(n => n.type === 'EXPENSE_DECIDED' && n.recipientUserId === vendorA.id));
    assert.ok(h.repo.notifications.some(n => n.type === 'EXPENSE_DECIDED' && n.recipientUserId === accountant.id));

    // Admin uploads v2 document on behalf of expense -> Vendor A gets immediate INVOICE_UPLOADED priority notification
    const up2 = await h.service.uploadMultipartInvoice(admin, created.id, {
      originalname: 'inv-v2.xml',
      mimetype: 'application/xml',
      size: 10,
      buffer: Buffer.from('<HDon/>'),
    });
    assert.equal(up2.invoice.version, 2);
    assert.ok(
      h.repo.notifications.some(
        n =>
          n.type === 'INVOICE_UPLOADED' &&
          n.recipientUserId === vendorA.id &&
          n.metadata?.priority === 'important',
      ),
    );
    await h.service.processExtractionJob(h.queuedPayloads[1]);

    // Approving mismatch/fraud without mandatory reason must fail; approving with reason succeeds
    await assert.rejects(() => h.service.decideExpense(admin, created.id, { decision: 'approved', reason: '' }));
    const approved = await h.service.decideExpense(admin, created.id, {
      decision: 'approved',
      reason: 'Đã xác minh ngoại lệ với NCC',
    });
    assert.equal(approved.status, 'approved');
    const approvedSummary = await h.service.getDashboardSummary(admin);
    assert.equal(approvedSummary.approvedTotalVnd, 11000000);
    assert.equal(approvedSummary.approvedVatVnd, 1000000);
    assert.equal(approvedSummary.topVendors[0].approvedVnd, 11000000);
    assert.equal(approvedSummary.topVendors[0].outstandingVnd, 0);
    assert.equal(approvedSummary.fraudBlockedTotalVnd, 0);
    await assert.rejects(() => h.service.editInvoiceFields(admin, created.id, up2.invoice.id, { totalVnd: 1 }));
    await assert.rejects(() => h.service.uploadMultipartInvoice(vendorA, created.id, {
      originalname: 'inv-v3.xml',
      mimetype: 'application/xml',
      size: 5,
      buffer: Buffer.from('<HDon/>'),
    }));

    // Verify SHA-256 audit hash chain integrity & tamper detection
    const validChain = await h.service.verifyAuditChain(admin);
    assert.equal(validChain.valid, true);
    assert.equal(validChain.checkedCount, h.repo.audits.length);
    assert.equal(validChain.brokenAtSeq, null);

    h.repo.audits[1].action = 'TAMPERED_ACTION';
    const brokenChain = await h.service.verifyAuditChain(admin);
    assert.equal(brokenChain.valid, false);
    assert.equal(brokenChain.brokenAtSeq, 2);
  });

  it('supports Vendors CRUD, Watchlist CRUD, and Demo Sandbox evaluation', async () => {
    const h = makeHarness();

    const vendor = await h.service.createVendor(admin, {
      name: 'New Partner Co',
      taxCode: '0100109106',
      email: 'partner@example.vn',
    });
    assert.equal(vendor.status, 'active');
    const updated = await h.service.updateVendor(admin, vendor.id, { status: 'inactive' });
    assert.equal(updated.status, 'inactive');
    await assert.rejects(() => h.service.createVendor(accountant, {
      name: 'Forbidden',
      taxCode: '0100109106',
      email: 'x@example.vn',
    }));

    const watch = await h.service.createWatchlistEntry(admin, {
      taxCode: '0312345679',
      companyName: 'Shell Co',
      riskLevel: 'high',
      reason: 'High risk MST',
    });
    assert.equal((await h.service.listWatchlist(accountant)).length, 2);
    await h.service.deleteWatchlistEntry(admin, watch.id);
    assert.equal((await h.service.listWatchlist(admin)).length, 1);

    const cfg = h.demo.getConfig();
    assert.equal(cfg.demoMode, true);
    assert.equal(cfg.accounts.length, 3);
    const samples = await h.demo.listSamples();
    assert.equal(samples.length, 1);
    const evaluated = await h.demo.evaluateSample(DEMO_SAMPLE.id);
    assert.equal(evaluated.sample.id, DEMO_SAMPLE.id);
    assert.equal(evaluated.fraudFindings.length, 1);

    // Ephemeral user invoice upload evaluation on #demo (never persisted to DB)
    const uploadEval = await h.demo.evaluateUpload(
      {
        originalname: 'custom-invoice.xml',
        mimetype: 'application/xml',
        size: 32,
        buffer: Buffer.from('<HDon><SHDon>0001</SHDon></HDon>'),
      },
      '198.51.100.11',
    );
    assert.equal(uploadEval.sample.id, 'user-upload');
    assert.equal(uploadEval.extractedFields.invoiceNumber, 'INV-001');
    await assert.rejects(() =>
      h.demo.evaluateUpload(
        {
          originalname: 'malicious.xml',
          mimetype: 'application/xml',
          size: 20,
          buffer: Buffer.from('<!DOCTYPE foo><html/>'),
        },
        '198.51.100.11',
      ),
    );

    // Isolated demo sandbox provisioning (6 rich multi-status expenses) & IP rate limit
    const sandbox = await h.demo.createSandboxOrganization('198.51.100.10');
    assert.equal(sandbox.accounts.length, 3);
    assert.equal(sandbox.seededVendorsCount, 2);
    assert.equal(sandbox.seededExpensesCount, 6);
    assert.equal((await h.repo.listVendors(sandbox.organizationId)).length, 2);
    const seededExpenses = await h.repo.listExpenses(sandbox.organizationId);
    assert.equal(seededExpenses.length, 6);
    assert.ok(seededExpenses.some(e => e.status === 'approved'));
    assert.ok(seededExpenses.some(e => e.status === 'proposed'));
    assert.ok(seededExpenses.some(e => e.status === 'mismatch'));
    assert.ok(seededExpenses.some(e => e.status === 'assigned'));
    const seededInvoices = await h.repo.listAllOrgInvoices(sandbox.organizationId);
    assert.equal(seededInvoices.length, 4);
    for (const inv of seededInvoices) {
      const stored = await h.storage.getObject(inv.storageKey, inv.storageBackend);
      assert.ok(stored.byteLength > 0);
      if (inv.mimeType === 'application/pdf') {
        assert.ok(stored.toString('utf8').startsWith('%PDF-1.4'));
        assert.ok(stored.toString('utf8').includes('%%EOF'));
      } else {
        assert.ok(stored.toString('utf8').includes('<HDon>'));
      }
    }
    assert.equal((await h.repo.listWatchlist(sandbox.organizationId)).length, 1);
    assert.equal((await h.repo.listAuditEvents(sandbox.organizationId)).length, 1);
    await h.demo.createSandboxOrganization('198.51.100.10');
    await assert.rejects(() => h.demo.createSandboxOrganization('198.51.100.10'));
  });

  it('retries extraction 3 times on failure and emits EXTRACTION_FAILED', async () => {
    const h = makeHarness(10);
    const created = await h.service.createExpense(admin, {
      vendorId: vendorA.vendorId!,
      title: 'Retry Test',
      description: '',
      currency: 'VND',
      expectedSubtotalVnd: 10000000,
      expectedVatVnd: 1000000,
    });
    assert.ok(h.repo.audits.length >= 1);

    await h.service.uploadMultipartInvoice(vendorA, created.id, {
      originalname: 'broken.png',
      mimetype: 'image/png',
      size: 12,
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00]),
    });
    await h.service.processExtractionJob(h.queuedPayloads[0]);
    const detail = await h.service.getExpenseDetail(admin, created.id);
    assert.equal(detail.expense.status, 'failed');
    assert.equal(detail.jobs[0].status, 'failed');
    assert.equal(detail.jobs[0].attempts, 3);
    assert.ok(h.repo.notifications.some(n => n.type === 'EXTRACTION_FAILED'));
  });

  it('exposes OpenAPI 3.1.0 spec for single-enterprise product with no feature flags or registration', () => {
    const spec = buildOpenApiSpec('http://localhost:8081');
    assert.equal(spec.openapi, '3.1.0');
    assert.equal(spec.components.securitySchemes.cookieAuth.name, 'VERUNE_SESSION');
    assert.ok('/api/v1/expenses' in spec.paths);
    assert.ok('/api/v1/vendors' in spec.paths);
    assert.ok('/api/v1/watchlist' in spec.paths);
    assert.ok('/api/v1/audit-events' in spec.paths);
    assert.ok('/api/v1/organization' in spec.paths);
    assert.ok('/api/v1/demo/sandbox' in spec.paths);
    assert.ok('/api/v1/demo/samples' in spec.paths);
    assert.ok('/api/v1/notifications/stream' in spec.paths);
    assert.ok(!('/api/v1/features' in spec.paths));
    assert.ok(!('/api/v1/auth/register' in spec.paths));
  });

  it('rejects unsafe MIME types on upload/confirm and enforces safe download headers', async () => {
    assert.equal(inferAllowedExpenseMimeType('evil.html', 'text/html'), null);
    assert.equal(inferAllowedExpenseMimeType('evil.svg', 'image/svg+xml'), null);
    assert.equal(inferAllowedExpenseMimeType('invoice.xml', ''), 'application/xml');
    assert.equal(inferAllowedExpenseMimeType('invoice.xml', 'application/octet-stream'), 'application/xml');
    assert.deepEqual(safeDownloadMimeType('evil.html', 'text/html'), { mimeType: 'application/octet-stream', inline: false });
    assert.deepEqual(safeDownloadMimeType('invoice.pdf', 'application/pdf'), { mimeType: 'application/pdf', inline: true });

    const h = makeHarness();
    const created = await h.service.createExpense(admin, {
      vendorId: vendorA.vendorId!,
      title: 'MIME Guard Test',
      description: '',
      currency: 'VND',
      expectedSubtotalVnd: 100000,
      expectedVatVnd: 10000,
    });
    await assert.rejects(() => h.service.uploadMultipartInvoice(vendorA, created.id, {
      originalname: 'xss.html',
      mimetype: 'text/html',
      size: 10,
      buffer: Buffer.from('<script>alert(1)</script>'),
    }));
    await assert.rejects(() => h.service.confirmPresignedUpload(vendorA, created.id, {
      storageKey: `${ORG}/expense-${created.id}/xss.svg`,
      filename: 'xss.svg',
      mimeType: 'image/svg+xml',
      byteSize: 10,
    }));
  });

  it('guards state transitions, stale extraction jobs, and inactive invoice edits', async () => {
    const h = makeHarness();
    const created = await h.service.createExpense(admin, {
      vendorId: vendorA.vendorId!,
      title: 'Versioning Guard',
      description: '',
      currency: 'VND',
      expectedSubtotalVnd: 10000000,
      expectedVatVnd: 1000000,
    });
    await assert.rejects(() => h.service.proposeExpense(accountant, created.id));
    await assert.rejects(() => h.service.decideExpense(admin, created.id, { decision: 'approved', reason: '' }));

    const up1 = await h.service.uploadMultipartInvoice(vendorA, created.id, {
      originalname: 'inv-v1.xml',
      mimetype: 'application/xml',
      size: 10,
      buffer: Buffer.from('<HDon/>'),
    });
    const up2 = await h.service.uploadMultipartInvoice(vendorA, created.id, {
      originalname: 'inv-v2.xml',
      mimetype: 'application/xml',
      size: 10,
      buffer: Buffer.from('<HDon/>'),
    });
    await assert.rejects(() => h.service.proposeExpense(accountant, created.id));
    await assert.rejects(() => h.service.decideExpense(admin, created.id, { decision: 'approved', reason: '' }));
    await assert.rejects(() => h.service.editInvoiceFields(accountant, created.id, up1.invoice.id, { totalVnd: 11000000 }));

    await h.service.processExtractionJob(h.queuedPayloads[0]);
    const detail = await h.service.getExpenseDetail(admin, created.id);
    assert.equal(detail.expense.activeInvoiceId, up2.invoice.id);
    assert.equal(detail.expense.status, 'processing');
  });

  it('parses RESP2 frames accurately across fragmented TCP chunks and handles MST/fallback parity', async () => {
    assert.equal(parseRespResponse(Buffer.from('$10\r\nhello')), null);
    assert.deepEqual(parseRespResponse(Buffer.from('$5\r\nhello\r\n')), { kind: 'ok', value: 'hello', bytesConsumed: 11 });
    assert.deepEqual(parseRespResponse(Buffer.from('$-1\r\n')), { kind: 'ok', value: null, bytesConsumed: 5 });
    assert.deepEqual(parseRespResponse(Buffer.from('+OK\r\n')), { kind: 'ok', value: 'OK', bytesConsumed: 5 });
    assert.deepEqual(parseRespResponse(Buffer.from('-ERR bad\r\n')), { kind: 'error', message: 'ERR bad', bytesConsumed: 10 });
    const utf8 = 'hóa đơn';
    const utf8Buf = Buffer.from(`$${Buffer.byteLength(utf8, 'utf8')}\r\n${utf8}\r\n`, 'utf8');
    assert.deepEqual(parseRespResponse(utf8Buf), { kind: 'ok', value: utf8, bytesConsumed: utf8Buf.length });

    assert.equal(validateVnMst('0312456782'), true);
    assert.equal(validateVnMst('0312456782-001'), true);
    assert.equal(validateVnMst('0312456782-000'), false);
    assert.equal(validateVnMst('0312456782-INVALID'), false);

    const cfg = readApiConfig({ API_AGENT_SERVICE_URL: 'http://127.0.0.1:1', API_AGENT_TIMEOUT_MS: '500' });
    const client = new HttpExpenseAgentClient(cfg);
    const res = await client.match({
      expected: {
        code: 'EXP-1',
        expectedSubtotalVnd: 1000,
        expectedVatVnd: 100,
        expectedTotalVnd: 1100,
        vendorTaxCode: '0312456782',
        buyerTaxCode: '0101234567',
        currency: 'VND',
      },
      extracted: {
        invoiceNumber: 'INV-1',
        invoiceSeries: '1C26',
        issueDate: '2026-12-24',
        sellerTaxCode: '',
        buyerTaxCode: '0101234567',
        subtotalVnd: 1000,
        vatAmountVnd: 100,
        totalVnd: 1100,
      },
      runFraudShield: true,
    });
    assert.ok(res.mismatchReasons.some(r => r.code === 'MISSING_SELLER_TAX_CODE'));
  });

  it('notifies only enterprise admins with priority security badge when password reset is requested', async () => {
    const h = makeHarness();

    await h.service.notifyAdminsPasswordResetRequested({
      organizationId: admin.organizationId,
      userId: accountant.id,
      email: accountant.email,
      fullName: accountant.fullName,
      role: 'accountant',
      expiresInMinutes: 15,
    });

    const adminNotifs = h.repo.notifications.filter(
      n => n.type === 'PASSWORD_RESET_REQUESTED' && n.recipientUserId === admin.id,
    );
    const accNotifs = h.repo.notifications.filter(
      n => n.type === 'PASSWORD_RESET_REQUESTED' && n.recipientUserId === accountant.id,
    );
    assert.equal(adminNotifs.length, 1);
    assert.equal(accNotifs.length, 0);
    assert.equal(adminNotifs[0].linkPath, '#users');
    assert.equal(adminNotifs[0].metadata.priority, 'important');
    assert.equal(adminNotifs[0].metadata.badgeLabel, 'Quan trọng · Bảo mật');
    assert.ok(h.published.some(n => n.recipientUserId === admin.id && n.type === 'PASSWORD_RESET_REQUESTED'));
  });

  it('powers Fraud Center, VAT/Vendor Reports CSV (UTF-8 BOM), Vendor Portal, Sidebar Counts, and dry-run Precheck', async () => {
    const h = makeHarness();
    const created = await h.service.createExpense(admin, {
      vendorId: vendorA.vendorId!,
      title: 'Dịch vụ hạ tầng Cloud Q4',
      description: '',
      currency: 'VND',
      expectedSubtotalVnd: 10000000,
      expectedVatVnd: 1000000,
      expectedTotalVnd: 11000000,
      dueDate: '2026-12-31',
    });

    // Dry-run precheck by Vendor returns OCR/Fraud analysis WITHOUT mutating expense status or saving invoices
    const precheck = await h.service.precheckInvoice(vendorA, created.id, {
      originalname: 'draft-invoice.xml',
      mimetype: 'application/xml',
      size: 16,
      buffer: Buffer.from('<HDon>draft</HDon>'),
      sha256: 'precheck-sha256',
    });
    assert.equal(precheck.filename, 'draft-invoice.xml');
    assert.equal(precheck.extractedFields.invoiceNumber, 'INV-001');
    assert.equal(h.repo.invoices.length, 0);
    assert.equal((await h.repo.getExpense(ORG, created.id))?.status, 'assigned');

    // Sidebar counts for Vendor shows 1 urgent action
    const vendorCounts = await h.service.getSidebarCounts(vendorA);
    assert.equal(vendorCounts.vendorActionCount, 1);

    // Upload real invoice & process extraction (produces 1 fraud finding + mismatch)
    await h.service.uploadMultipartInvoice(vendorA, created.id, {
      originalname: 'official-v1.xml',
      mimetype: 'application/xml',
      size: 20,
      buffer: Buffer.from('<HDon>official</HDon>'),
    });
    await h.service.processExtractionJob(h.queuedPayloads[0]);

    // Fraud Center aggregates active fraud findings for Admin/Accountant and rejects Vendor
    const fraudRes = await h.service.listFraudAlerts(accountant);
    assert.equal(fraudRes.counts.total, 1);
    assert.equal(fraudRes.counts.critical, 1);
    assert.equal(fraudRes.items[0].expenseCode, created.code);
    await assert.rejects(() => h.service.listFraudAlerts(vendorA));

    // Staff sidebar counts reflect review queue & fraud alerts
    const staffCounts = await h.service.getSidebarCounts(accountant);
    assert.equal(staffCounts.reviewQueueCount, 1);
    assert.equal(staffCounts.fraudAlertCount, 1);

    // Reports summary + UTF-8 BOM CSV exports
    const report = await h.service.getReportsSummary(accountant);
    assert.equal(report.totals.expenseCount, 1);
    assert.equal(report.totals.fraudCount, 1);
    assert.equal(report.byVendor.length, 1);
    const vatCsv = await h.service.exportReportsCsv(accountant, 'vat_csv');
    assert.ok(vatCsv.startsWith('\uFEFF'));
    assert.ok(vatCsv.includes(created.code));
    const vendorCsv = await h.service.exportReportsCsv(accountant, 'vendor_csv');
    assert.ok(vendorCsv.startsWith('\uFEFF'));

    // Vendor Portal & Settlement CSV (and FORBIDDEN for staff)
    const portal = await h.service.getVendorPortal(vendorA);
    assert.equal(portal.kpis.totalAssigned, 1);
    assert.equal(portal.invoiceHistory.length, 1);
    assert.equal(portal.invoiceHistory[0].filename, 'official-v1.xml');
    const stmtCsv = await h.service.exportVendorStatementsCsv(vendorA);
    assert.ok(stmtCsv.startsWith('\uFEFF'));
    assert.ok(stmtCsv.includes('official-v1.xml'));
    await assert.rejects(() => h.service.getVendorPortal(accountant));
  });

  it('enforces magic-byte validation, inactive vendor guard, updateExpense re-match, reopen/cancel/reupload/comments, and CSV formula protection', async () => {
    const h = makeHarness();

    // CSV formula injection sanitization + UTF-8 BOM on audit CSV
    assert.equal(escapeCsvCell('=CMD|calc'), "'=CMD|calc");
    assert.equal(escapeCsvCell('+1+1'), "'+1+1");
    assert.equal(escapeCsvCell('-100000'), '-100000'); // negative VND amount preserved!
    assert.equal(escapeCsvCell('@SUM(A1)'), "'@SUM(A1)");
    const auditCsv = await h.service.exportAuditCsv(admin);
    assert.ok(auditCsv.startsWith('\uFEFF'));

    // Magic-byte validation rejects disguised payloads
    assert.equal(validateMagicBytes('application/pdf', Buffer.from('%PDF-1.7\n')), true);
    assert.equal(validateMagicBytes('application/pdf', Buffer.from('<html>evil</html>')), false);
    assert.equal(validateMagicBytes('application/xml', Buffer.from('<!DOCTYPE foo><HDon/>')), false);
    assert.equal(validateMagicBytes('application/xml', Buffer.from('<HDon/>')), true);

    // Inactive vendor cannot receive new expenses
    const inactiveVendor = await h.service.createVendor(admin, {
      name: 'Inactive Co',
      taxCode: '0100109106',
      email: 'inactive@example.vn',
    });
    await h.service.updateVendor(admin, inactiveVendor.id, { status: 'inactive' });
    await assert.rejects(() =>
      h.service.createExpense(admin, {
        vendorId: inactiveVendor.id,
        title: 'Blocked Expense',
        description: '',
        currency: 'VND',
        expectedSubtotalVnd: 1000000,
        expectedVatVnd: 100000,
      }),
    );

    // Sequential code generation + comments + updateExpense re-match + requestReupload + reopen + cancel
    const exp = await h.service.createExpense(accountant, {
      vendorId: vendorA.vendorId!,
      title: 'Lifecycle Suite',
      description: '',
      currency: 'VND',
      expectedSubtotalVnd: 10000000,
      expectedVatVnd: 1000000,
    });
    assert.match(exp.code, /^EXP-\d{4}-0001$/);

    // Disguised PNG rejected by magic bytes
    await assert.rejects(() =>
      h.service.uploadMultipartInvoice(vendorA, exp.id, {
        originalname: 'fake.png',
        mimetype: 'image/png',
        size: 10,
        buffer: Buffer.from('<script>1</script>'),
      }),
    );

    // Upload valid XML -> mismatch (agent returns 12M vs 11M expected)
    await h.service.uploadMultipartInvoice(vendorA, exp.id, {
      originalname: 'real.xml',
      mimetype: 'application/xml',
      size: 10,
      buffer: Buffer.from('<HDon/>'),
    });
    await h.service.processExtractionJob(h.queuedPayloads[0]);
    assert.equal((await h.repo.getExpense(ORG, exp.id))?.status, 'mismatch');

    // Update expectedTotalVnd to 12M -> automatic re-match transitions to matched!
    const rematched = await h.service.updateExpense(accountant, exp.id, { expectedTotalVnd: 12000000 });
    assert.equal(rematched.status, 'matched');

    // Comments between Accountant & Vendor
    const comment = await h.service.addComment(accountant, exp.id, { body: 'Vui lòng kiểm tra ký hiệu HĐ.' });
    assert.equal(comment.authorRole, 'accountant');
    assert.ok(h.repo.notifications.some(n => n.type === 'COMMENT_ADDED' && n.recipientUserId === vendorA.id));
    const detailWithComments = await h.service.getExpenseDetail(vendorA, exp.id);
    assert.equal(detailWithComments.comments.length, 1);

    // Accountant requests re-upload -> rejected + REUPLOAD_REQUESTED notification
    const reup = await h.service.requestReupload(accountant, exp.id, { reason: 'Thiếu mã CQT' });
    assert.equal(reup.status, 'rejected');
    assert.ok(h.repo.notifications.some(n => n.type === 'REUPLOAD_REQUESTED' && n.recipientUserId === vendorA.id));

    // Re-propose & approve -> then Admin safely reopens -> then Admin cancels
    await h.service.proposeExpense(accountant, exp.id);
    await h.service.decideExpense(admin, exp.id, { decision: 'approved', reason: 'Đã rà soát đầy đủ' });
    const reopened = await h.service.reopenExpense(admin, exp.id, { reason: 'Phê duyệt nhầm kỳ thuế' });
    assert.equal(reopened.status, 'matched');
    assert.equal(reopened.reopenedReason, 'Phê duyệt nhầm kỳ thuế');
    assert.ok(h.repo.notifications.some(n => n.type === 'EXPENSE_REOPENED'));

    const cancelled = await h.service.cancelExpense(admin, exp.id, { reason: 'Hủy giao dịch với NCC' });
    assert.equal(cancelled.status, 'cancelled');
    assert.equal(cancelled.cancelledReason, 'Hủy giao dịch với NCC');

    // Zero-typing draft intake matches vendor by MST and infers VAT rate & title
    const draft = await h.service.parseExpenseDraft(accountant, {
      originalname: 'draft-invoice.xml',
      mimetype: 'application/xml',
      size: 20,
      buffer: Buffer.from('<HDon><SHDon>0001</SHDon></HDon>'),
    });
    assert.equal(draft.matchedVendorId, vendorA.vendorId);
    assert.equal(draft.suggestedVatRatePct, 10);
    assert.ok(draft.suggestedTitle.includes('INV-001'));

    // Separation of Duties (SoD) blocks proposer from self-approving when enabled
    h.repo.approvalPolicy = {
      tolerancePct: 2,
      toleranceVnd: 50000,
      accountantSelfApproveMaxVnd: 5000000,
      enforceSeparationOfDuties: true,
    };
    const sodExp = await h.service.createExpense(admin, {
      vendorId: vendorA.vendorId!,
      title: 'SoD Policy Test',
      description: '',
      currency: 'VND',
      expectedSubtotalVnd: 10000000,
      expectedVatVnd: 1000000,
      expectedTotalVnd: 12000000,
    });
    await h.service.uploadMultipartInvoice(vendorA, sodExp.id, {
      originalname: 'sod.xml',
      mimetype: 'application/xml',
      size: 10,
      buffer: Buffer.from('<HDon/>'),
    });
    await h.service.processExtractionJob(h.queuedPayloads[h.queuedPayloads.length - 1]);
    await h.service.proposeExpense(admin, sodExp.id);
    await assert.rejects(() =>
      h.service.decideExpense(admin, sodExp.id, { decision: 'approved', reason: 'Self approve blocked by SoD' }),
    );
  });

  it('computes accurate TT80 deductible VAT, AP Aging, Cashflow Forecast, OOXML XLSX export, batch actions, and audit pagination', async () => {
    const h = makeHarness();

    // Create 3 expenses: 1 approved clean (deductible), 1 overdue matched (pending), 1 cancelled (ineligible)
    const expApproved = await h.service.createExpense(accountant, {
      vendorId: vendorA.vendorId!,
      title: 'Dịch vụ máy chủ đã duyệt',
      description: '',
      currency: 'VND',
      expectedSubtotalVnd: 10000000,
      expectedVatVnd: 1000000,
      expectedTotalVnd: 11000000,
      vatRatePct: 10,
      dueDate: '2026-12-30',
    });
    const invApproved = await h.service.uploadMultipartInvoice(vendorA, expApproved.id, {
      originalname: 'approved.xml',
      mimetype: 'application/xml',
      size: 20,
      buffer: Buffer.from('<HDon><SHDon>0001</SHDon></HDon>'),
    });
    await h.repo.updateInvoice(ORG, invApproved.invoice.id, {
      extractedFields: {
        invoiceNumber: '00000101',
        invoiceSeries: '1C26TMA',
        issueDate: '2026-12-10',
        sellerTaxCode: '0312456783',
        buyerTaxCode: '0101234567',
        subtotalVnd: 10000000,
        vatAmountVnd: 1000000,
        totalVnd: 11000000,
      },
      matchStatus: 'matched',
      mismatchReasons: [],
      fraudFindings: [],
    });
    await h.repo.updateExpense(ORG, expApproved.id, { status: 'matched' });
    await h.service.proposeExpense(accountant, expApproved.id);
    await h.service.decideExpense(admin, expApproved.id, { decision: 'approved', reason: 'Hợp lệ TT80' });

    const expOverdue = await h.service.createExpense(accountant, {
      vendorId: vendorB.vendorId!,
      title: 'Vật tư quá hạn 10 ngày',
      description: '',
      currency: 'VND',
      expectedSubtotalVnd: 5000000,
      expectedVatVnd: 400000,
      expectedTotalVnd: 5400000,
      vatRatePct: 8,
      dueDate: '2020-01-01',
    });
    await h.repo.updateExpense(ORG, expOverdue.id, { status: 'matched' });

    const expCancelled = await h.service.createExpense(accountant, {
      vendorId: vendorA.vendorId!,
      title: '=SUM(A1:A5) Formula Attack',
      description: '',
      currency: 'VND',
      expectedSubtotalVnd: 2000000,
      expectedVatVnd: 200000,
      expectedTotalVnd: 2200000,
    });
    await h.service.cancelExpense(admin, expCancelled.id, { reason: 'Hủy giao dịch trùng lặp' });

    const summary = await h.service.getReportsSummary(admin);
    assert.equal(summary.totals.deductibleCount, 1);
    assert.equal(summary.totals.deductibleVatVnd, 1000000);
    assert.equal(summary.totals.pendingVatVnd, 400000);
    assert.equal(summary.totals.expenseCount, 2); // cancelled excluded from active totals
    const overdue60 = summary.apAging.find(b => b.key === 'overdue_60_plus');
    assert.equal(overdue60?.count, 1);
    assert.equal(overdue60?.totalVnd, 5400000);
    const cfOverdue = summary.cashflowForecast.find(b => b.key === 'overdue');
    assert.equal(cfOverdue?.count, 1);

    // Filter by invoice NLap issueDate (2026-12-10)
    const filtered = await h.service.getReportsSummary(admin, { from: '2026-12-01', to: '2026-12-15' });
    assert.equal(filtered.vatRegister.length, 1);
    assert.equal(filtered.vatRegister[0].expenseId, expApproved.id);

    // Zero-CVE Pure-Node OOXML .xlsx binary check (PK\x03\x04 ZIP header & 3 worksheet entries)
    const xlsx = await h.service.exportReportsXlsx(admin);
    assert.equal(xlsx[0], 0x50); // 'P'
    assert.equal(xlsx[1], 0x4b); // 'K'
    assert.equal(xlsx[2], 0x03);
    assert.equal(xlsx[3], 0x04);
    assert.ok(xlsx.includes(Buffer.from('xl/worksheets/sheet1.xml')));
    assert.ok(xlsx.includes(Buffer.from('xl/worksheets/sheet2.xml')));
    assert.ok(xlsx.includes(Buffer.from('xl/worksheets/sheet3.xml')));

    // MISA CSV export check
    const misaCsv = await h.service.exportReportsCsv(admin, 'misa_csv');
    assert.ok(misaCsv.startsWith('\uFEFF'));
    assert.ok(misaCsv.includes('TK Nợ chi phí'));
    assert.ok(misaCsv.includes(',642,1331,331,'));

    // Batch propose & batch approve with per-item result
    const batchPropose = await h.service.batchProposeExpenses(accountant, {
      expenseIds: [expOverdue.id, expApproved.id],
      note: 'Đợt đề xuất tuần 4',
    });
    assert.deepEqual(batchPropose.succeededIds, [expOverdue.id]);
    assert.equal(batchPropose.failed.length, 1); // already approved fails cleanly

    const batchApprove = await h.service.batchApproveExpenses(admin, {
      expenseIds: [expOverdue.id, expCancelled.id],
      reason: 'Phê duyệt hàng loạt',
    });
    assert.deepEqual(batchApprove.succeededIds, [expOverdue.id]);
    assert.equal(batchApprove.failed.length, 1);

    // Audit Ledger pagination & actor resolution
    const page1 = await h.service.listAuditEventsPage(admin, 2, 0);
    assert.equal(page1.events.length, 2);
    assert.equal(page1.hasMore, true);
    assert.ok(page1.total > 2);
    assert.ok(page1.events[0].actorName);
    const page2 = await h.service.listAuditEventsPage(admin, 2, 2);
    assert.equal(page2.events.length, 2);
    assert.notEqual(page1.events[0].id, page2.events[0].id);
  });
});
