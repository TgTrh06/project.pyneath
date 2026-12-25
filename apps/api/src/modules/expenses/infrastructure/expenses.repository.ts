import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import type {
  ExpenseMatchStatus,
  ExpenseMismatchReason,
  ExpenseStatus,
  ExtractionJobStatus,
  FraudFlag,
  InvoiceExtractedFields,
  NotificationEmailStatus,
  NotificationType,
} from '@verune/contracts';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import { organizations, users } from '../../identity/infrastructure/identity.schema';
import type { ExpensesRepository, RecipientInfo } from '../application/expenses.ports';
import type {
  AuditEventEntity,
  ExpenseEntity,
  ExpenseInvoiceEntity,
  ExtractionJobEntity,
  NotificationEntity,
  VendorEntity,
  WatchlistEntryEntity,
} from '../domain/expenses';
import { computeAuditEventHash, GENESIS_PREV_HASH } from '../domain/hash-chain';
import {
  auditEvents,
  expenseInvoices,
  expenses,
  extractionJobs,
  mstWatchlist,
  notifications,
  vendors,
} from './expenses.schema';

function mapVendor(row: typeof vendors.$inferSelect): VendorEntity {
  return {
    id: row.id,
    organizationId: row.organizationId,
    code: row.code,
    name: row.name,
    taxCode: row.taxCode,
    email: row.email,
    status: row.status === 'inactive' ? 'inactive' : 'active',
    createdAt: row.createdAt,
  };
}

function mapWatchlist(row: typeof mstWatchlist.$inferSelect): WatchlistEntryEntity {
  return {
    id: row.id,
    organizationId: row.organizationId,
    taxCode: row.taxCode,
    companyName: row.companyName,
    riskLevel: row.riskLevel === 'critical' ? 'critical' : row.riskLevel === 'medium' ? 'medium' : 'high',
    reason: row.reason,
    createdBy: row.createdBy ?? null,
    createdAt: row.createdAt,
  };
}

function mapAudit(row: typeof auditEvents.$inferSelect): AuditEventEntity {
  return {
    id: row.id,
    organizationId: row.organizationId,
    seq: row.seq,
    actorId: row.actorId ?? null,
    actorRole: row.actorRole,
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    payload: row.payload ?? {},
    prevHash: row.prevHash,
    eventHash: row.eventHash,
    createdAt: row.createdAt,
  };
}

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
  constructor(private readonly uow: PostgresUnitOfWork) {}

  async getOrganizationTaxCode(organizationId: string): Promise<string> {
    const row = (
      await this.uow.reader().select({ taxCode: organizations.taxCode }).from(organizations).where(eq(organizations.id, organizationId))
    )[0];
    return row?.taxCode ?? '';
  }

  async getVendor(organizationId: string, vendorId: string): Promise<VendorEntity | undefined> {
    const row = (
      await this.uow
        .reader()
        .select()
        .from(vendors)
        .where(and(eq(vendors.organizationId, organizationId), eq(vendors.id, vendorId)))
    )[0];
    return row ? mapVendor(row) : undefined;
  }

  async listVendors(organizationId: string): Promise<VendorEntity[]> {
    const rows = await this.uow
      .reader()
      .select()
      .from(vendors)
      .where(eq(vendors.organizationId, organizationId))
      .orderBy(asc(vendors.name));
    return rows.map(mapVendor);
  }

  async createVendor(input: {
    organizationId: string;
    code: string;
    name: string;
    taxCode: string;
    email: string;
  }): Promise<VendorEntity> {
    const [row] = await this.uow
      .reader()
      .insert(vendors)
      .values({
        organizationId: input.organizationId,
        code: input.code,
        name: input.name,
        taxCode: input.taxCode,
        email: input.email,
        status: 'active',
      })
      .returning();
    return mapVendor(row);
  }

  async updateVendor(
    organizationId: string,
    vendorId: string,
    patch: Partial<{ name: string; taxCode: string; email: string; status: 'active' | 'inactive' }>,
  ): Promise<VendorEntity | undefined> {
    const [row] = await this.uow
      .reader()
      .update(vendors)
      .set(patch)
      .where(and(eq(vendors.organizationId, organizationId), eq(vendors.id, vendorId)))
      .returning();
    return row ? mapVendor(row) : undefined;
  }

  async listWatchlist(organizationId: string): Promise<WatchlistEntryEntity[]> {
    const rows = await this.uow
      .reader()
      .select()
      .from(mstWatchlist)
      .where(eq(mstWatchlist.organizationId, organizationId))
      .orderBy(desc(mstWatchlist.createdAt));
    return rows.map(mapWatchlist);
  }

  async listWatchlistTaxCodes(organizationId: string): Promise<string[]> {
    const rows = await this.uow
      .reader()
      .select({ taxCode: mstWatchlist.taxCode })
      .from(mstWatchlist)
      .where(eq(mstWatchlist.organizationId, organizationId));
    return rows.map(r => r.taxCode);
  }

  async createWatchlistEntry(input: {
    organizationId: string;
    taxCode: string;
    companyName: string;
    riskLevel: 'medium' | 'high' | 'critical';
    reason: string;
    createdBy: string;
  }): Promise<WatchlistEntryEntity> {
    const [row] = await this.uow
      .reader()
      .insert(mstWatchlist)
      .values({
        organizationId: input.organizationId,
        taxCode: input.taxCode,
        companyName: input.companyName,
        riskLevel: input.riskLevel,
        reason: input.reason,
        createdBy: input.createdBy,
      })
      .returning();
    return mapWatchlist(row);
  }

  async deleteWatchlistEntry(organizationId: string, entryId: string): Promise<boolean> {
    const deleted = await this.uow
      .reader()
      .delete(mstWatchlist)
      .where(and(eq(mstWatchlist.organizationId, organizationId), eq(mstWatchlist.id, entryId)))
      .returning({ id: mstWatchlist.id });
    return deleted.length > 0;
  }

  async appendAuditEvent(input: {
    organizationId: string;
    actorId: string | null;
    actorRole: string;
    action: string;
    targetType: string;
    targetId: string;
    payload: Record<string, unknown>;
  }): Promise<AuditEventEntity> {
    return this.uow.run(async ctx => {
      const tx = this.uow.reader(ctx);
      // Advisory transaction lock keyed by organizationId keeps seq strictly linear per org.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${input.organizationId}))`);
      const last = (
        await tx
          .select({ seq: auditEvents.seq, eventHash: auditEvents.eventHash })
          .from(auditEvents)
          .where(eq(auditEvents.organizationId, input.organizationId))
          .orderBy(desc(auditEvents.seq))
          .limit(1)
      )[0];
      const seq = (last?.seq ?? 0) + 1;
      const prevHash = last?.eventHash ?? GENESIS_PREV_HASH;
      const createdAt = new Date();
      const eventHash = computeAuditEventHash({
        organizationId: input.organizationId,
        seq,
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        payload: input.payload,
        prevHash,
        createdAtIso: createdAt.toISOString(),
      });
      const [inserted] = await tx
        .insert(auditEvents)
        .values({
          organizationId: input.organizationId,
          seq,
          actorId: input.actorId,
          actorRole: input.actorRole,
          action: input.action,
          targetType: input.targetType,
          targetId: input.targetId,
          payload: input.payload,
          prevHash,
          eventHash,
          createdAt,
        })
        .returning();
      return mapAudit(inserted);
    });
  }

  async listAuditEvents(organizationId: string, limit = 100): Promise<AuditEventEntity[]> {
    const rows = await this.uow
      .reader()
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.organizationId, organizationId))
      .orderBy(desc(auditEvents.seq))
      .limit(Math.max(1, Math.min(500, limit)));
    return rows.map(mapAudit);
  }

  async listAllAuditEventsAsc(organizationId: string): Promise<AuditEventEntity[]> {
    const rows = await this.uow
      .reader()
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.organizationId, organizationId))
      .orderBy(asc(auditEvents.seq));
    return rows.map(mapAudit);
  }

  async listExistingHashesAndKeys(
    organizationId: string,
    excludeInvoiceId?: string,
  ): Promise<{ hashes: string[]; invoiceKeys: string[] }> {
    const rows = await this.uow
      .reader()
      .select({
        id: expenseInvoices.id,
        sha256: expenseInvoices.sha256,
        extractedFields: expenseInvoices.extractedFields,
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
      const ext = r.extractedFields;
      if (ext?.sellerTaxCode && ext?.invoiceNumber) {
        invoiceKeys.push(`${ext.sellerTaxCode.trim()}|${(ext.invoiceSeries || '').trim()}|${ext.invoiceNumber.trim()}`);
      }
    }
    return { hashes, invoiceKeys };
  }

  async listRecipientsByVendor(organizationId: string, vendorId: string): Promise<RecipientInfo[]> {
    const rows = await this.uow
      .reader()
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        vendorId: users.vendorId,
      })
      .from(users)
      .where(
        and(
          eq(users.organizationId, organizationId),
          eq(users.vendorId, vendorId),
          eq(users.status, 'active'),
        ),
      );
    return rows.map(r => ({
      ...r,
      role: (r.role === 'admin' || r.role === 'accountant' ? r.role : 'vendor') as RecipientInfo['role'],
      vendorId: r.vendorId ?? null,
    }));
  }

  async listStaffRecipients(organizationId: string): Promise<RecipientInfo[]> {
    const rows = await this.uow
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
        role: r.role as 'admin' | 'accountant',
        vendorId: null,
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
    createdBy: string | null;
  }): Promise<ExpenseEntity> {
    const [row] = await this.uow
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
        createdBy: input.createdBy,
        status: 'assigned',
      })
      .returning();
    const vendor = await this.getVendor(input.organizationId, input.vendorId);
    return mapExpense(row, vendor ? { name: vendor.name, taxCode: vendor.taxCode } : undefined);
  }

  async listExpenses(
    organizationId: string,
    filter?: { vendorId?: string; status?: ExpenseStatus },
  ): Promise<ExpenseEntity[]> {
    const conditions = [eq(expenses.organizationId, organizationId)];
    if (filter?.vendorId) conditions.push(eq(expenses.vendorId, filter.vendorId));
    if (filter?.status) conditions.push(eq(expenses.status, filter.status));

    const rows = await this.uow
      .reader()
      .select({
        expense: expenses,
        vendorName: vendors.name,
        vendorTaxCode: vendors.taxCode,
      })
      .from(expenses)
      .leftJoin(vendors, eq(expenses.vendorId, vendors.id))
      .where(and(...conditions))
      .orderBy(desc(expenses.updatedAt));
    return rows.map(r =>
      mapExpense(
        r.expense,
        r.vendorName ? { name: r.vendorName, taxCode: r.vendorTaxCode ?? '' } : undefined,
      ),
    );
  }

  async listActiveInvoicesWithFraud(organizationId: string): Promise<ExpenseInvoiceEntity[]> {
    const rows = await this.uow
      .reader()
      .select()
      .from(expenseInvoices)
      .where(and(eq(expenseInvoices.organizationId, organizationId), eq(expenseInvoices.isActive, true)));
    return rows.map(mapInvoice).filter(inv => inv.fraudFindings.length > 0);
  }

  async listAllOrgInvoices(organizationId: string): Promise<ExpenseInvoiceEntity[]> {
    const rows = await this.uow
      .reader()
      .select()
      .from(expenseInvoices)
      .where(eq(expenseInvoices.organizationId, organizationId))
      .orderBy(desc(expenseInvoices.createdAt));
    return rows.map(mapInvoice);
  }

  async getExpense(organizationId: string, expenseId: string): Promise<ExpenseEntity | undefined> {
    const row = (
      await this.uow
        .reader()
        .select({
          expense: expenses,
          vendorName: vendors.name,
          vendorTaxCode: vendors.taxCode,
        })
        .from(expenses)
        .leftJoin(vendors, eq(expenses.vendorId, vendors.id))
        .where(and(eq(expenses.organizationId, organizationId), eq(expenses.id, expenseId)))
    )[0];
    if (!row) return undefined;
    return mapExpense(
      row.expense,
      row.vendorName ? { name: row.vendorName, taxCode: row.vendorTaxCode ?? '' } : undefined,
    );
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
    const [updated] = await this.uow
      .reader()
      .update(expenses)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(expenses.organizationId, organizationId), eq(expenses.id, expenseId)))
      .returning();
    if (!updated) return undefined;
    const vendor = await this.getVendor(organizationId, updated.vendorId);
    return mapExpense(updated, vendor ? { name: vendor.name, taxCode: vendor.taxCode } : undefined);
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
    submittedBy: string | null;
  }): Promise<ExpenseInvoiceEntity> {
    return this.uow.run(async ctx => {
      const tx = this.uow.reader(ctx);
      const existing = await tx
        .select({ version: expenseInvoices.version })
        .from(expenseInvoices)
        .where(eq(expenseInvoices.expenseId, input.expenseId))
        .orderBy(desc(expenseInvoices.version))
        .limit(1);
      const nextVersion = (existing[0]?.version ?? 0) + 1;

      await tx
        .update(expenseInvoices)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(expenseInvoices.expenseId, input.expenseId));

      const [created] = await tx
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
          submittedBy: input.submittedBy,
          matchStatus: 'pending',
        })
        .returning();
      return mapInvoice(created);
    });
  }

  async listInvoices(organizationId: string, expenseId: string): Promise<ExpenseInvoiceEntity[]> {
    const rows = await this.uow
      .reader()
      .select()
      .from(expenseInvoices)
      .where(and(eq(expenseInvoices.organizationId, organizationId), eq(expenseInvoices.expenseId, expenseId)))
      .orderBy(desc(expenseInvoices.version));
    return rows.map(mapInvoice);
  }

  async getInvoice(organizationId: string, expenseId: string, invoiceId: string): Promise<ExpenseInvoiceEntity | undefined> {
    const row = (
      await this.uow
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
      extractedFields: InvoiceExtractedFields | null;
      editedFields: Partial<InvoiceExtractedFields> | null;
      matchStatus: ExpenseMatchStatus;
      mismatchReasons: ExpenseMismatchReason[];
      fraudFindings: FraudFlag[];
      extractionProvider: string | null;
    }>,
  ): Promise<ExpenseInvoiceEntity | undefined> {
    const [updated] = await this.uow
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
    const [created] = await this.uow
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
    const rows = await this.uow
      .reader()
      .select()
      .from(extractionJobs)
      .where(and(eq(extractionJobs.organizationId, organizationId), eq(extractionJobs.expenseId, expenseId)))
      .orderBy(desc(extractionJobs.createdAt));
    return rows.map(mapJob);
  }

  async getJob(organizationId: string, expenseId: string, jobId: string): Promise<ExtractionJobEntity | undefined> {
    const row = (
      await this.uow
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
    const [updated] = await this.uow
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
    const [created] = await this.uow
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
    await this.uow
      .reader()
      .update(notifications)
      .set({ emailStatus, emailError: emailError ?? null })
      .where(eq(notifications.id, notificationId));
  }

  async listNotifications(organizationId: string, recipientUserId: string, limit = 50): Promise<NotificationEntity[]> {
    const rows = await this.uow
      .reader()
      .select()
      .from(notifications)
      .where(and(eq(notifications.organizationId, organizationId), eq(notifications.recipientUserId, recipientUserId)))
      .orderBy(desc(notifications.createdAt))
      .limit(Math.max(1, Math.min(200, limit)));
    return rows.map(mapNotification);
  }

  async countUnreadNotifications(organizationId: string, recipientUserId: string): Promise<number> {
    const rows = await this.uow
      .reader()
      .select({ id: notifications.id, readAt: notifications.readAt })
      .from(notifications)
      .where(and(eq(notifications.organizationId, organizationId), eq(notifications.recipientUserId, recipientUserId)));
    return rows.filter(r => !r.readAt).length;
  }

  async markNotificationRead(organizationId: string, recipientUserId: string, notificationId: string): Promise<boolean> {
    const updated = await this.uow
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
    const updated = await this.uow
      .reader()
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.organizationId, organizationId), eq(notifications.recipientUserId, recipientUserId)))
      .returning({ id: notifications.id });
    return updated.length;
  }
}
