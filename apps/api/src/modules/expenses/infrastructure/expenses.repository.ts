import { Injectable } from '@nestjs/common';
import { and, desc, eq, ne, isNull } from 'drizzle-orm';
import type {
  ExpenseMatchStatus,
  ExpenseMismatchReason,
  ExpenseStatus,
  ExtractionJobStatus,
  FraudFlag,
  NotificationEmailStatus,
  NotificationType,
  OjtExtractedFields,
} from '@verune/contracts';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import { organizations, users } from '../../identity/infrastructure/identity.schema';
import { mstWatchlist, vendors } from '../../reconciliation/infrastructure/reconciliation.schema';
import type { ExpensesRepository, RecipientInfo, VendorSummary } from '../application/expenses.ports';
import type {
  ExpenseEntity,
  ExpenseInvoiceEntity,
  ExtractionJobEntity,
  NotificationEntity,
} from '../domain/expenses';
import { expenseInvoices, expenses, extractionJobs, notifications } from './expenses.schema';

function mapExpense(row: typeof expenses.$inferSelect, vendor?: { name: string; taxCode: string }): ExpenseEntity {
  return {
    id: row.id,
    organizationId: row.organizationId,
    vendorId: row.vendorId,
    vendorName: vendor?.name,
    vendorTaxCode: vendor?.taxCode,
    code: row.code,
    title: row.title,
    description: row.description,
    currency: row.currency,
    expectedSubtotalVnd: row.expectedSubtotalVnd,
    expectedVatVnd: row.expectedVatVnd,
    expectedTotalVnd: row.expectedTotalVnd,
    dueDate: row.dueDate ?? null,
    status: row.status as ExpenseStatus,
    activeInvoiceId: row.activeInvoiceId ?? null,
    createdBy: row.createdBy ?? null,
    proposedBy: row.proposedBy ?? null,
    proposedAt: row.proposedAt ?? null,
    decidedBy: row.decidedBy ?? null,
    decisionReason: row.decisionReason ?? null,
    decidedAt: row.decidedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapInvoice(row: typeof expenseInvoices.$inferSelect): ExpenseInvoiceEntity {
  return {
    id: row.id,
    organizationId: row.organizationId,
    expenseId: row.expenseId,
    version: row.version,
    isActive: row.isActive,
    filename: row.filename,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    sha256: row.sha256,
    storageKey: row.storageKey,
    storageBackend: row.storageBackend === 's3' ? 's3' : 'local',
    extractedFields: row.extractedFields ?? null,
    editedFields: row.editedFields ?? null,
    matchStatus: row.matchStatus as ExpenseMatchStatus,
    mismatchReasons: row.mismatchReasons ?? [],
    fraudFindings: row.fraudFindings ?? [],
    extractionProvider: row.extractionProvider ?? null,
    submittedBy: row.submittedBy ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapJob(row: typeof extractionJobs.$inferSelect): ExtractionJobEntity {
  return {
    id: row.id,
    organizationId: row.organizationId,
    expenseId: row.expenseId,
    invoiceId: row.invoiceId,
    queueJobId: row.queueJobId ?? null,
    status: row.status as ExtractionJobStatus,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    lastError: row.lastError ?? null,
    startedAt: row.startedAt ?? null,
    finishedAt: row.finishedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapNotification(row: typeof notifications.$inferSelect): NotificationEntity {
  return {
    id: row.id,
    organizationId: row.organizationId,
    recipientUserId: row.recipientUserId,
    type: row.type as NotificationType,
    title: row.title,
    body: row.body,
    linkPath: row.linkPath,
    metadata: row.metadata ?? {},
    readAt: row.readAt ?? null,
    emailStatus: row.emailStatus as NotificationEmailStatus,
    emailError: row.emailError ?? null,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class DrizzleExpensesRepository implements ExpensesRepository {
  constructor(private readonly transactions: PostgresUnitOfWork) {}

  async getOrganizationTaxCode(organizationId: string): Promise<string> {
    const row = (
      await this.transactions
        .reader()
        .select({ taxCode: organizations.taxCode })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
    )[0];
    return row?.taxCode ?? '';
  }

  async getVendor(organizationId: string, vendorId: string): Promise<VendorSummary | undefined> {
    const row = (
      await this.transactions
        .reader()
        .select({ id: vendors.id, name: vendors.name, taxCode: vendors.taxCode, email: vendors.email })
        .from(vendors)
        .where(and(eq(vendors.organizationId, organizationId), eq(vendors.id, vendorId)))
    )[0];
    return row;
  }

  async listVendors(organizationId: string): Promise<VendorSummary[]> {
    return this.transactions
      .reader()
      .select({ id: vendors.id, name: vendors.name, taxCode: vendors.taxCode, email: vendors.email })
      .from(vendors)
      .where(eq(vendors.organizationId, organizationId));
  }

  async listWatchlistTaxCodes(organizationId: string): Promise<string[]> {
    const rows = await this.transactions
      .reader()
      .select({ taxCode: mstWatchlist.taxCode })
      .from(mstWatchlist)
      .where(eq(mstWatchlist.organizationId, organizationId));
    return rows.map(r => r.taxCode);
  }

  async listExistingHashesAndKeys(
    organizationId: string,
    excludeInvoiceId?: string,
  ): Promise<{ hashes: string[]; invoiceKeys: string[] }> {
    const rows = await this.transactions
      .reader()
      .select({
        id: expenseInvoices.id,
        sha256: expenseInvoices.sha256,
        extractedFields: expenseInvoices.extractedFields,
        editedFields: expenseInvoices.editedFields,
      })
      .from(expenseInvoices)
      .where(
        excludeInvoiceId
          ? and(eq(expenseInvoices.organizationId, organizationId), ne(expenseInvoices.id, excludeInvoiceId))
          : eq(expenseInvoices.organizationId, organizationId),
      );
    const hashes: string[] = [];
    const invoiceKeys: string[] = [];
    for (const r of rows) {
      if (r.sha256) hashes.push(r.sha256);
      const seller = r.editedFields?.sellerTaxCode ?? r.extractedFields?.sellerTaxCode ?? '';
      const series = r.editedFields?.invoiceSeries ?? r.extractedFields?.invoiceSeries ?? '';
      const num = r.editedFields?.invoiceNumber ?? r.extractedFields?.invoiceNumber ?? '';
      if (seller && num) invoiceKeys.push(`${seller}|${series}|${num}`);
    }
    return { hashes, invoiceKeys };
  }

  async listRecipientsByVendor(organizationId: string, vendorId: string): Promise<RecipientInfo[]> {
    const rows = await this.transactions
      .reader()
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        vendorId: users.vendorId,
      })
      .from(users)
      .where(and(eq(users.organizationId, organizationId), eq(users.vendorId, vendorId), eq(users.status, 'active')));
    return rows.map(r => ({
      ...r,
      role: (r.role === 'admin' ? 'admin' : r.role === 'accountant' ? 'accountant' : 'vendor') as RecipientInfo['role'],
      vendorId: r.vendorId ?? null,
    }));
  }

  async listStaffRecipients(organizationId: string): Promise<RecipientInfo[]> {
    const rows = await this.transactions
      .reader()
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        vendorId: users.vendorId,
      })
      .from(users)
      .where(and(eq(users.organizationId, organizationId), eq(users.status, 'active')));
    return rows
      .filter(r => r.role === 'admin' || r.role === 'accountant')
      .map(r => ({
        ...r,
        role: (r.role === 'admin' ? 'admin' : 'accountant') as RecipientInfo['role'],
        vendorId: r.vendorId ?? null,
      }));
  }

  async createExpense(input: {
    organizationId: string;
    vendorId: string;
    code: string;
    title: string;
    description: string;
    currency: string;
    expectedSubtotalVnd: number;
    expectedVatVnd: number;
    expectedTotalVnd: number;
    dueDate: string | null;
    createdBy: string;
  }): Promise<ExpenseEntity> {
    const [created] = await this.transactions
      .reader()
      .insert(expenses)
      .values({
        organizationId: input.organizationId,
        vendorId: input.vendorId,
        code: input.code,
        title: input.title,
        description: input.description,
        currency: input.currency,
        expectedSubtotalVnd: input.expectedSubtotalVnd,
        expectedVatVnd: input.expectedVatVnd,
        expectedTotalVnd: input.expectedTotalVnd,
        dueDate: input.dueDate,
        status: 'assigned',
        createdBy: input.createdBy,
      })
      .returning();
    const vendor = await this.getVendor(input.organizationId, input.vendorId);
    return mapExpense(created, vendor);
  }

  async listExpenses(
    organizationId: string,
    filter?: { vendorId?: string; status?: ExpenseStatus },
  ): Promise<ExpenseEntity[]> {
    const conds = [eq(expenses.organizationId, organizationId)];
    if (filter?.vendorId) conds.push(eq(expenses.vendorId, filter.vendorId));
    if (filter?.status) conds.push(eq(expenses.status, filter.status));

    const rows = await this.transactions
      .reader()
      .select({ expense: expenses, vendorName: vendors.name, vendorTaxCode: vendors.taxCode })
      .from(expenses)
      .leftJoin(vendors, eq(expenses.vendorId, vendors.id))
      .where(and(...conds))
      .orderBy(desc(expenses.createdAt));

    return rows.map(r =>
      mapExpense(r.expense, r.vendorName ? { name: r.vendorName, taxCode: r.vendorTaxCode ?? '' } : undefined),
    );
  }

  async getExpense(organizationId: string, expenseId: string): Promise<ExpenseEntity | undefined> {
    const row = (
      await this.transactions
        .reader()
        .select({ expense: expenses, vendorName: vendors.name, vendorTaxCode: vendors.taxCode })
        .from(expenses)
        .leftJoin(vendors, eq(expenses.vendorId, vendors.id))
        .where(and(eq(expenses.organizationId, organizationId), eq(expenses.id, expenseId)))
    )[0];
    if (!row) return undefined;
    return mapExpense(row.expense, row.vendorName ? { name: row.vendorName, taxCode: row.vendorTaxCode ?? '' } : undefined);
  }

  async updateExpense(
    organizationId: string,
    expenseId: string,
    patch: Partial<{
      title: string;
      description: string;
      expectedSubtotalVnd: number;
      expectedVatVnd: number;
      expectedTotalVnd: number;
      dueDate: string | null;
      status: ExpenseStatus;
      activeInvoiceId: string | null;
      proposedBy: string | null;
      proposedAt: Date | null;
      decidedBy: string | null;
      decisionReason: string | null;
      decidedAt: Date | null;
    }>,
  ): Promise<ExpenseEntity | undefined> {
    const [updated] = await this.transactions
      .reader()
      .update(expenses)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(expenses.organizationId, organizationId), eq(expenses.id, expenseId)))
      .returning();
    if (!updated) return undefined;
    const vendor = await this.getVendor(organizationId, updated.vendorId);
    return mapExpense(updated, vendor);
  }

  async createInvoiceVersion(input: {
    organizationId: string;
    expenseId: string;
    filename: string;
    mimeType: string;
    byteSize: number;
    sha256: string;
    storageKey: string;
    storageBackend: 's3' | 'local';
    submittedBy: string;
  }): Promise<ExpenseInvoiceEntity> {
    const existing = await this.listInvoices(input.organizationId, input.expenseId);
    const nextVersion = existing.reduce((max, item) => Math.max(max, item.version), 0) + 1;
    if (existing.length > 0) {
      await this.transactions
        .reader()
        .update(expenseInvoices)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(eq(expenseInvoices.organizationId, input.organizationId), eq(expenseInvoices.expenseId, input.expenseId)));
    }
    const [created] = await this.transactions
      .reader()
      .insert(expenseInvoices)
      .values({
        organizationId: input.organizationId,
        expenseId: input.expenseId,
        version: nextVersion,
        isActive: true,
        filename: input.filename,
        mimeType: input.mimeType,
        byteSize: input.byteSize,
        sha256: input.sha256,
        storageKey: input.storageKey,
        storageBackend: input.storageBackend,
        matchStatus: 'pending',
        mismatchReasons: [],
        fraudFindings: [],
        submittedBy: input.submittedBy,
      })
      .returning();
    return mapInvoice(created);
  }

  async listInvoices(organizationId: string, expenseId: string): Promise<ExpenseInvoiceEntity[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(expenseInvoices)
      .where(and(eq(expenseInvoices.organizationId, organizationId), eq(expenseInvoices.expenseId, expenseId)))
      .orderBy(desc(expenseInvoices.version));
    return rows.map(mapInvoice);
  }

  async getInvoice(organizationId: string, expenseId: string, invoiceId: string): Promise<ExpenseInvoiceEntity | undefined> {
    const row = (
      await this.transactions
        .reader()
        .select()
        .from(expenseInvoices)
        .where(
          and(
            eq(expenseInvoices.organizationId, organizationId),
            eq(expenseInvoices.expenseId, expenseId),
            eq(expenseInvoices.id, invoiceId),
          ),
        )
    )[0];
    return row ? mapInvoice(row) : undefined;
  }

  async updateInvoice(
    organizationId: string,
    invoiceId: string,
    patch: Partial<{
      extractedFields: OjtExtractedFields | null;
      editedFields: Partial<OjtExtractedFields> | null;
      matchStatus: ExpenseMatchStatus;
      mismatchReasons: ExpenseMismatchReason[];
      fraudFindings: FraudFlag[];
      extractionProvider: string | null;
    }>,
  ): Promise<ExpenseInvoiceEntity | undefined> {
    const [updated] = await this.transactions
      .reader()
      .update(expenseInvoices)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(expenseInvoices.organizationId, organizationId), eq(expenseInvoices.id, invoiceId)))
      .returning();
    return updated ? mapInvoice(updated) : undefined;
  }

  async createJob(input: {
    organizationId: string;
    expenseId: string;
    invoiceId: string;
    maxAttempts?: number;
  }): Promise<ExtractionJobEntity> {
    const [created] = await this.transactions
      .reader()
      .insert(extractionJobs)
      .values({
        organizationId: input.organizationId,
        expenseId: input.expenseId,
        invoiceId: input.invoiceId,
        status: 'queued',
        attempts: 0,
        maxAttempts: input.maxAttempts ?? 3,
      })
      .returning();
    return mapJob(created);
  }

  async listJobs(organizationId: string, expenseId: string): Promise<ExtractionJobEntity[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(extractionJobs)
      .where(and(eq(extractionJobs.organizationId, organizationId), eq(extractionJobs.expenseId, expenseId)))
      .orderBy(desc(extractionJobs.createdAt));
    return rows.map(mapJob);
  }

  async getJob(organizationId: string, expenseId: string, jobId: string): Promise<ExtractionJobEntity | undefined> {
    const row = (
      await this.transactions
        .reader()
        .select()
        .from(extractionJobs)
        .where(
          and(
            eq(extractionJobs.organizationId, organizationId),
            eq(extractionJobs.expenseId, expenseId),
            eq(extractionJobs.id, jobId),
          ),
        )
    )[0];
    return row ? mapJob(row) : undefined;
  }

  async updateJob(
    organizationId: string,
    jobId: string,
    patch: Partial<{
      queueJobId: string | null;
      status: ExtractionJobStatus;
      attempts: number;
      lastError: string | null;
      startedAt: Date | null;
      finishedAt: Date | null;
    }>,
  ): Promise<ExtractionJobEntity | undefined> {
    const [updated] = await this.transactions
      .reader()
      .update(extractionJobs)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(extractionJobs.organizationId, organizationId), eq(extractionJobs.id, jobId)))
      .returning();
    return updated ? mapJob(updated) : undefined;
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
    const [created] = await this.transactions
      .reader()
      .insert(notifications)
      .values({
        organizationId: input.organizationId,
        recipientUserId: input.recipientUserId,
        type: input.type,
        title: input.title,
        body: input.body,
        linkPath: input.linkPath,
        metadata: input.metadata ?? {},
        emailStatus: input.emailStatus ?? 'pending',
        emailError: input.emailError ?? null,
      })
      .returning();
    return mapNotification(created);
  }

  async updateNotificationEmailStatus(
    notificationId: string,
    emailStatus: NotificationEmailStatus,
    emailError?: string | null,
  ): Promise<void> {
    await this.transactions
      .reader()
      .update(notifications)
      .set({ emailStatus, emailError: emailError ?? null })
      .where(eq(notifications.id, notificationId));
  }

  async listNotifications(organizationId: string, recipientUserId: string, limit = 50): Promise<NotificationEntity[]> {
    const rows = await this.transactions
      .reader()
      .select()
      .from(notifications)
      .where(and(eq(notifications.organizationId, organizationId), eq(notifications.recipientUserId, recipientUserId)))
      .orderBy(desc(notifications.createdAt))
      .limit(Math.max(1, Math.min(100, limit)));
    return rows.map(mapNotification);
  }

  async countUnreadNotifications(organizationId: string, recipientUserId: string): Promise<number> {
    const rows = await this.transactions
      .reader()
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.organizationId, organizationId),
          eq(notifications.recipientUserId, recipientUserId),
          isNull(notifications.readAt),
        ),
      );
    return rows.length;
  }

  async markNotificationRead(organizationId: string, recipientUserId: string, notificationId: string): Promise<boolean> {
    const updated = await this.transactions
      .reader()
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notifications.organizationId, organizationId),
          eq(notifications.recipientUserId, recipientUserId),
          eq(notifications.id, notificationId),
        ),
      )
      .returning({ id: notifications.id });
    return updated.length > 0;
  }

  async markAllNotificationsRead(organizationId: string, recipientUserId: string): Promise<number> {
    const updated = await this.transactions
      .reader()
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notifications.organizationId, organizationId),
          eq(notifications.recipientUserId, recipientUserId),
          isNull(notifications.readAt),
        ),
      )
      .returning({ id: notifications.id });
    return updated.length;
  }
}
