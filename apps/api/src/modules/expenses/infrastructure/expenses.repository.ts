import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import type {
  ApprovalPolicy,
  ExpenseMatchStatus,
  ExpenseMismatchReason,
  ExpenseStatus,
  ExtractionJobStatus,
  FraudFlag,
  InvoiceExtractedFields,
  InvoiceLineItem,
  InvoiceOverrideRecord,
  InvoiceSignatureDetails,
  NotificationEmailStatus,
  NotificationType,
} from '@verune/contracts';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import { organizations, users } from '../../identity/infrastructure/identity.schema';
import type {
  ExistingHashesExclude,
  ExpensesRepository,
  RecipientInfo,
} from '../application/expenses.ports';
import {
  mergeExtractedFields,
  type AuditEventEntity,
  type ExpenseCommentEntity,
  type ExpenseEntity,
  type ExpenseInvoiceEntity,
  type ExtractionJobEntity,
  type NotificationEntity,
  type VendorEntity,
  type WatchlistEntryEntity,
} from '../domain/expenses';
import { computeAuditEventHash, GENESIS_PREV_HASH } from '../domain/hash-chain';
import {
  auditEvents,
  expenseComments,
  expenseInvoices,
  expenses,
  extractionJobs,
  mstWatchlist,
  notifications,
  organizationCounters,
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

function mapAudit(
  row: typeof auditEvents.$inferSelect,
  actor?: { fullName?: string | null; email?: string | null },
): AuditEventEntity {
  return {
    id: row.id,
    organizationId: row.organizationId,
    seq: row.seq,
    actorId: row.actorId ?? null,
    actorRole: row.actorRole,
    actorName: actor?.fullName ?? null,
    actorEmail: actor?.email ?? null,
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
    vatRatePct: row.vatRatePct ?? null,
    dueDate: row.dueDate ?? null,
    status: row.status as ExpenseStatus,
    activeInvoiceId: row.activeInvoiceId ?? null,
    createdBy: row.createdBy ?? null,
    proposedBy: row.proposedBy ?? null,
    proposedAt: row.proposedAt ?? null,
    proposalNote: row.proposalNote ?? null,
    decidedBy: row.decidedBy ?? null,
    decisionReason: row.decisionReason ?? null,
    decidedAt: row.decidedAt ?? null,
    reopenedAt: row.reopenedAt ?? null,
    reopenedReason: row.reopenedReason ?? null,
    cancelledAt: row.cancelledAt ?? null,
    cancelledReason: row.cancelledReason ?? null,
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
    templateCode: row.templateCode ?? null,
    taxAuthorityCode: row.taxAuthorityCode ?? null,
    sellerBankAccount: row.sellerBankAccount ?? null,
    sellerBankName: row.sellerBankName ?? null,
    hasDigitalSignature: row.hasDigitalSignature ?? null,
    signatureValid: row.signatureValid ?? null,
    signatureDetails: row.signatureDetails ?? null,
    lineItems: row.lineItems ?? [],
    fieldConfidences: row.fieldConfidences ?? {},
    overrideHistory: row.overrideHistory ?? [],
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
    lockedUntil: row.lockedUntil ?? null,
    lockedBy: row.lockedBy ?? null,
    startedAt: row.startedAt ?? null,
    finishedAt: row.finishedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapComment(row: typeof expenseComments.$inferSelect): ExpenseCommentEntity {
  return {
    id: row.id,
    organizationId: row.organizationId,
    expenseId: row.expenseId,
    authorId: row.authorId ?? null,
    authorName: row.authorName,
    authorRole: row.authorRole,
    body: row.body,
    createdAt: row.createdAt,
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

  async getOrganizationApprovalPolicy(organizationId: string): Promise<ApprovalPolicy> {
    const row = (
      await this.uow
        .reader()
        .select({ approvalPolicy: organizations.approvalPolicy })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
    )[0];
    const raw = row?.approvalPolicy ?? {};
    return {
      tolerancePct: typeof raw.tolerancePct === 'number' ? raw.tolerancePct : 2,
      toleranceVnd: typeof raw.toleranceVnd === 'number' ? raw.toleranceVnd : 50000,
      accountantSelfApproveMaxVnd:
        typeof raw.accountantSelfApproveMaxVnd === 'number' ? raw.accountantSelfApproveMaxVnd : 0,
      enforceSeparationOfDuties: Boolean(raw.enforceSeparationOfDuties ?? false),
    };
  }

  async nextSequenceCode(
    organizationId: string,
    scope: string,
    prefix: string,
    padWidth = 4,
  ): Promise<string> {
    const [row] = await this.uow
      .reader()
      .insert(organizationCounters)
      .values({ organizationId, scope, nextValue: 1 })
      .onConflictDoUpdate({
        target: [organizationCounters.organizationId, organizationCounters.scope],
        set: { nextValue: sql`${organizationCounters.nextValue} + 1` },
      })
      .returning({ nextValue: organizationCounters.nextValue });
    const num = row?.nextValue ?? 1;
    return `${prefix}${String(num).padStart(padWidth, '0')}`;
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

  async listAuditEvents(organizationId: string, limit = 100, offset = 0): Promise<AuditEventEntity[]> {
    const safeLimit = Math.max(1, Math.min(500, limit));
    const safeOffset = Math.max(0, offset);
    const rows = await this.uow
      .reader()
      .select({
        event: auditEvents,
        actorName: users.fullName,
        actorEmail: users.email,
      })
      .from(auditEvents)
      .leftJoin(users, eq(auditEvents.actorId, users.id))
      .where(eq(auditEvents.organizationId, organizationId))
      .orderBy(desc(auditEvents.seq))
      .limit(safeLimit)
      .offset(safeOffset);
    return rows.map(r => mapAudit(r.event, { fullName: r.actorName, email: r.actorEmail }));
  }

  async countAuditEvents(organizationId: string): Promise<number> {
    const [row] = await this.uow
      .reader()
      .select({ count: sql<number>`count(*)::int` })
      .from(auditEvents)
      .where(eq(auditEvents.organizationId, organizationId));
    return Number(row?.count ?? 0);
  }

  async listAllAuditEventsAsc(organizationId: string): Promise<AuditEventEntity[]> {
    const rows = await this.uow
      .reader()
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.organizationId, organizationId))
      .orderBy(asc(auditEvents.seq));
    return rows.map(r => mapAudit(r));
  }

  async listExistingHashesAndKeys(
    organizationId: string,
    exclude?: ExistingHashesExclude,
  ): Promise<{ hashes: string[]; invoiceKeys: string[] }> {
    const excludeInvoiceId = typeof exclude === 'string' ? exclude : exclude?.excludeInvoiceId;
    const excludeExpenseId = typeof exclude === 'string' ? undefined : exclude?.excludeExpenseId;

    const conditions = [eq(expenseInvoices.organizationId, organizationId)];
    if (excludeInvoiceId) conditions.push(ne(expenseInvoices.id, excludeInvoiceId));
    if (excludeExpenseId) conditions.push(ne(expenseInvoices.expenseId, excludeExpenseId));

    const rows = await this.uow
      .reader()
      .select({
        id: expenseInvoices.id,
        sha256: expenseInvoices.sha256,
        extractedFields: expenseInvoices.extractedFields,
        editedFields: expenseInvoices.editedFields,
      })
      .from(expenseInvoices)
      .where(and(...conditions));

    const hashes: string[] = [];
    const invoiceKeys: string[] = [];
    for (const r of rows) {
      if (r.sha256) hashes.push(r.sha256);
      const effective = mergeExtractedFields(r.extractedFields ?? null, r.editedFields ?? null);
      if (effective.sellerTaxCode && effective.invoiceNumber) {
        invoiceKeys.push(
          `${effective.sellerTaxCode.trim()}|${effective.invoiceSeries.trim()}|${effective.invoiceNumber.trim()}`,
        );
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
    vatRatePct?: number | null;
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
        vatRatePct: input.vatRatePct ?? null,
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
      .where(
        and(
          eq(expenseInvoices.organizationId, organizationId),
          eq(expenseInvoices.isActive, true),
          sql`jsonb_array_length(${expenseInvoices.fraudFindings}) > 0`,
        ),
      );
    return rows.map(mapInvoice);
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
      vatRatePct: number | null;
      dueDate: string | null;
      status: ExpenseStatus;
      activeInvoiceId: string | null;
      proposedBy: string | null;
      proposedAt: Date | null;
      proposalNote: string | null;
      decidedBy: string | null;
      decisionReason: string | null;
      decidedAt: Date | null;
      reopenedAt: Date | null;
      reopenedReason: string | null;
      cancelledAt: Date | null;
      cancelledReason: string | null;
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
      // Advisory lock per expenseId guarantees collision-free sequential version numbering under concurrent uploads.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${input.expenseId}))`);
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
      templateCode: string | null;
      taxAuthorityCode: string | null;
      sellerBankAccount: string | null;
      sellerBankName: string | null;
      hasDigitalSignature: boolean | null;
      signatureValid: boolean | null;
      signatureDetails: InvoiceSignatureDetails | null;
      lineItems: InvoiceLineItem[];
      fieldConfidences: Record<string, number>;
      overrideHistory: InvoiceOverrideRecord[];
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
      lockedUntil: Date | null;
      lockedBy: string | null;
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

  async claimPendingExtractionJobs(
    workerId: string,
    limit: number,
    leaseMs: number,
  ): Promise<ExtractionJobEntity[]> {
    const safeLimit = Math.max(1, Math.min(10, Math.floor(limit)));
    const safeLeaseMs = Math.max(5000, Math.min(600_000, Math.floor(leaseMs)));
    return this.uow.run(async ctx => {
      const tx = this.uow.reader(ctx);
      const res = await tx.execute(sql`
        WITH next_jobs AS (
          SELECT id
          FROM extraction_jobs
          WHERE (status = 'queued' AND (locked_until IS NULL OR locked_until <= NOW()))
             OR (status IN ('processing', 'retrying') AND locked_until IS NOT NULL AND locked_until <= NOW())
          ORDER BY created_at ASC
          LIMIT ${safeLimit}
          FOR UPDATE SKIP LOCKED
        )
        UPDATE extraction_jobs j
        SET status = CASE WHEN j.attempts > 0 THEN 'retrying' ELSE 'processing' END,
            locked_until = NOW() + (${safeLeaseMs} * INTERVAL '1 millisecond'),
            locked_by = ${workerId},
            started_at = COALESCE(j.started_at, NOW()),
            updated_at = NOW()
        FROM next_jobs
        WHERE j.id = next_jobs.id
        RETURNING
          j.id,
          j.organization_id AS "organizationId",
          j.expense_id AS "expenseId",
          j.invoice_id AS "invoiceId",
          j.queue_job_id AS "queueJobId",
          j.status,
          j.attempts,
          j.max_attempts AS "maxAttempts",
          j.last_error AS "lastError",
          j.locked_until AS "lockedUntil",
          j.locked_by AS "lockedBy",
          j.started_at AS "startedAt",
          j.finished_at AS "finishedAt",
          j.created_at AS "createdAt",
          j.updated_at AS "updatedAt"
      `);
      return (res.rows as Array<Record<string, unknown>>).map(r => ({
        id: String(r.id),
        organizationId: String(r.organizationId),
        expenseId: String(r.expenseId),
        invoiceId: String(r.invoiceId),
        queueJobId: r.queueJobId ? String(r.queueJobId) : null,
        status: String(r.status) as ExtractionJobStatus,
        attempts: Number(r.attempts ?? 0),
        maxAttempts: Number(r.maxAttempts ?? 3),
        lastError: r.lastError ? String(r.lastError) : null,
        lockedUntil: r.lockedUntil ? new Date(String(r.lockedUntil)) : null,
        lockedBy: r.lockedBy ? String(r.lockedBy) : null,
        startedAt: r.startedAt ? new Date(String(r.startedAt)) : null,
        finishedAt: r.finishedAt ? new Date(String(r.finishedAt)) : null,
        createdAt: new Date(String(r.createdAt)),
        updatedAt: new Date(String(r.updatedAt)),
      }));
    });
  }

  async listComments(organizationId: string, expenseId: string): Promise<ExpenseCommentEntity[]> {
    const rows = await this.uow
      .reader()
      .select()
      .from(expenseComments)
      .where(and(eq(expenseComments.organizationId, organizationId), eq(expenseComments.expenseId, expenseId)))
      .orderBy(asc(expenseComments.createdAt));
    return rows.map(mapComment);
  }

  async createComment(input: {
    organizationId: string;
    expenseId: string;
    authorId: string | null;
    authorName: string;
    authorRole: string;
    body: string;
  }): Promise<ExpenseCommentEntity> {
    const [created] = await this.uow
      .reader()
      .insert(expenseComments)
      .values(input)
      .returning();
    return mapComment(created);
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
    const [row] = await this.uow
      .reader()
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(
        and(
          eq(notifications.organizationId, organizationId),
          eq(notifications.recipientUserId, recipientUserId),
          isNull(notifications.readAt),
        ),
      );
    return Number(row?.count ?? 0);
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
