import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, notInArray } from 'drizzle-orm';
import type {
  BundleStatus,
  DocType,
  ExtractionStatus,
  OverallMatchStatus,
  PipelineMetrics,
  RiskLevel,
} from '@pyneath/contracts';
import { PostgresUnitOfWork } from '../../../platform/database/postgres-unit-of-work';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import type {
  AppendAuditEventInput,
  BundleDetailRecord,
  ReconciliationRepository,
} from '../application/reconciliation.ports';
import { computeAuditEventHash, GENESIS_PREV_HASH } from '../domain/hash-chain';
import type {
  AuditEventRecord,
  BundleRecord,
  ClarificationMessageRecord,
  ClarificationThreadRecord,
  DocumentRecord,
  GrnRecord,
  InvoiceLineItemRecord,
  MatchResultRecord,
  MstWatchlistRecord,
  PurchaseOrderRecord,
  TolerancePolicyRecord,
  VendorBankAccountRecord,
  VendorRecord,
} from '../domain/reconciliation';
import {
  auditEvents,
  clarificationMessages,
  clarificationThreads,
  goodsReceiptNotes,
  grnLineItems,
  invoiceLineItems,
  matchResults,
  mstWatchlist,
  poLineItems,
  purchaseOrders,
  reconciliationBundles,
  reconciliationDocuments,
  showcaseEvalSessions,
  tolerancePolicies,
  vendorBankAccounts,
  vendors,
} from './reconciliation.schema';

function mapBundleRow(
  row: typeof reconciliationBundles.$inferSelect,
  vendorName?: string,
): BundleRecord {
  return {
    id: row.id,
    reviewLedger: row.reviewLedger ?? {},
    organizationId: row.organizationId,
    vendorId: row.vendorId,
    ...(vendorName ? { vendorName } : {}),
    purchaseOrderId: row.purchaseOrderId,
    grnId: row.grnId,
    bundleCode: row.bundleCode,
    version: row.version,
    parentBundleId: row.parentBundleId,
    invoiceNumber: row.invoiceNumber,
    invoiceSeries: row.invoiceSeries,
    vendorTaxCode: row.vendorTaxCode,
    status: row.status as BundleStatus,
    riskLevel: row.riskLevel as RiskLevel,
    fieldCorrectionRate: Number(row.fieldCorrectionRate ?? 0),
    ocrEditedFieldsCount: row.ocrEditedFieldsCount,
    ocrTotalFieldsCount: row.ocrTotalFieldsCount,
    editedFieldKeys: Array.isArray(row.editedFieldKeys) ? row.editedFieldKeys : [],
    submittedBy: row.submittedBy,
    proposedBy: row.proposedBy,
    proposedAt: row.proposedAt,
    decidedBy: row.decidedBy,
    decisionReason: row.decisionReason,
    decidedAt: row.decidedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapPolicyRow(row: typeof tolerancePolicies.$inferSelect): TolerancePolicyRecord {
  return {
    ocrRequiredThreshold: row.ocrRequiredThreshold,
    exceptionCodes: row.exceptionCodes,
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    priceTolerancePct: Number(row.priceTolerancePct),
    qtyTolerancePct: Number(row.qtyTolerancePct),
    amountToleranceVnd: Number(row.amountToleranceVnd),
    autoApproveMaxVnd: Number(row.autoApproveMaxVnd),
    isDefault: row.isDefault,
    updatedAt: row.updatedAt,
  };
}

function mapAuditRow(row: typeof auditEvents.$inferSelect): AuditEventRecord {
  return {
    id: row.id,
    organizationId: row.organizationId,
    seq: row.seq,
    bundleId: row.bundleId,
    actorId: row.actorId,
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

@Injectable()
export class DrizzleReconciliationRepository implements ReconciliationRepository {
  saveReviewLedger(bundleId: string, ledger: import('@pyneath/contracts').ReviewLedger, now: Date, context: TransactionContext, resetProposal = true): Promise<void> {
    return this.run(async () => {
      await this.transactions.reader(context).update(reconciliationBundles).set({
        reviewLedger: ledger, updatedAt: now, ...(resetProposal ? { proposedBy: null, proposedAt: null } : {}),
      }).where(eq(reconciliationBundles.id, bundleId));
    });
  }
  constructor(private readonly transactions: PostgresUnitOfWork) {}

  private async run<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch {
      throw new ServiceUnavailableException();
    }
  }

  // --- Vendors & Bank Accounts ---

  listVendors(organizationId: string): Promise<VendorRecord[]> {
    return this.run(async () => {
      const rows = await this.transactions
        .reader()
        .select()
        .from(vendors)
        .where(eq(vendors.organizationId, organizationId))
        .orderBy(asc(vendors.createdAt));
      return rows.map(row => ({
        ...row,
        status: row.status === 'suspended' ? 'suspended' : 'active',
      }));
    });
  }

  findVendorById(vendorId: string, context?: TransactionContext): Promise<VendorRecord | undefined> {
    return this.run(async () => {
      const query=this.transactions.reader(context).select().from(vendors).where(eq(vendors.id,vendorId));
      const [row]=context?await query.for('update'):await query;
      return row?{...row,status:row.status==='suspended'?'suspended':'active'}:undefined;
    });
  }

  findVendorByTaxCode(organizationId: string, taxCode: string): Promise<VendorRecord | undefined> {
    return this.run(async () => {
      const row = (
        await this.transactions
          .reader()
          .select()
          .from(vendors)
          .where(and(eq(vendors.organizationId, organizationId), eq(vendors.taxCode, taxCode)))
      )[0];
      if (!row) return undefined;
      return { ...row, status: row.status === 'suspended' ? 'suspended' : 'active' };
    });
  }

  createVendor(
    input: { organizationId: string; code: string; name: string; taxCode: string; email: string },
    context?: TransactionContext,
  ): Promise<VendorRecord | undefined> {
    return this.run(async () => {
      const row = (
        await this.transactions
          .reader(context)
          .insert(vendors)
          .values({
            organizationId: input.organizationId,
            code: input.code,
            name: input.name,
            taxCode: input.taxCode,
            email: input.email,
            status: 'active',
          })
          .onConflictDoNothing()
          .returning()
      )[0];
      if (!row) return undefined;
      return { ...row, status: row.status === 'suspended' ? 'suspended' : 'active' };
    });
  }

  listVendorBankAccounts(organizationId: string, vendorId: string): Promise<VendorBankAccountRecord[]> {
    return this.run(async () =>
      this.transactions
        .reader()
        .select()
        .from(vendorBankAccounts)
        .where(and(eq(vendorBankAccounts.organizationId, organizationId), eq(vendorBankAccounts.vendorId, vendorId)))
        .orderBy(desc(vendorBankAccounts.isPrimary), asc(vendorBankAccounts.createdAt)),
    );
  }

  createVendorBankAccount(
    input: {
      organizationId: string;
      vendorId: string;
      bankName: string;
      accountNumber: string;
      accountHolder: string;
      isVerified: boolean;
      isPrimary: boolean;
      verifiedBy: string | null;
      verifiedAt: Date | null;
    },
    context?: TransactionContext,
  ): Promise<VendorBankAccountRecord> {
    return this.run(async () => {
      const tx = this.transactions.reader(context);
      if (input.isPrimary) {
        await tx
          .update(vendorBankAccounts)
          .set({ isPrimary: false })
          .where(and(eq(vendorBankAccounts.organizationId, input.organizationId), eq(vendorBankAccounts.vendorId, input.vendorId)));
      }
      return (
        await tx
          .insert(vendorBankAccounts)
          .values(input)
          .returning()
      )[0];
    });
  }

  // --- MST Watchlist & Tolerance Policies ---

  listMstWatchlist(organizationId: string): Promise<MstWatchlistRecord[]> {
    return this.run(async () => {
      const rows = await this.transactions
        .reader()
        .select()
        .from(mstWatchlist)
        .where(eq(mstWatchlist.organizationId, organizationId))
        .orderBy(desc(mstWatchlist.createdAt));
      return rows.map(row => ({
        ...row,
        riskLevel: row.riskLevel === 'high' ? 'high' : 'critical',
      }));
    });
  }

  createMstWatchlistEntry(
    input: {
      organizationId: string;
      taxCode: string;
      companyName: string;
      riskLevel: 'high' | 'critical';
      reason: string;
      createdBy: string;
    },
    context?: TransactionContext,
  ): Promise<MstWatchlistRecord | undefined> {
    return this.run(async () => {
      const row = (
        await this.transactions
          .reader(context)
          .insert(mstWatchlist)
          .values(input)
          .onConflictDoNothing()
          .returning()
      )[0];
      if (!row) return undefined;
      return { ...row, riskLevel: row.riskLevel === 'high' ? 'high' : 'critical' };
    });
  }

  deleteMstWatchlistEntry(
    organizationId: string,
    entryId: string,
    context?: TransactionContext,
  ): Promise<boolean> {
    return this.run(async () => {
      const deleted = await this.transactions
        .reader(context)
        .delete(mstWatchlist)
        .where(and(eq(mstWatchlist.id, entryId), eq(mstWatchlist.organizationId, organizationId)))
        .returning({ id: mstWatchlist.id });
      return deleted.length > 0;
    });
  }

  listTolerancePolicies(organizationId: string): Promise<TolerancePolicyRecord[]> {
    return this.run(async () => {
      const rows = await this.transactions
        .reader()
        .select()
        .from(tolerancePolicies)
        .where(eq(tolerancePolicies.organizationId, organizationId))
        .orderBy(desc(tolerancePolicies.isDefault), desc(tolerancePolicies.updatedAt));
      return rows.map(mapPolicyRow);
    });
  }

  ensureDefaultTolerancePolicy(
    organizationId: string,
    context?: TransactionContext,
  ): Promise<TolerancePolicyRecord> {
    return this.run(async () => {
      const tx = this.transactions.reader(context);
      const query = tx.select().from(tolerancePolicies).where(eq(tolerancePolicies.organizationId, organizationId)).orderBy(desc(tolerancePolicies.isDefault));
      const existing = await (context ? query.for('update') : query);
      if (existing.length > 0) return mapPolicyRow(existing[0]);

      const [created] = await tx
        .insert(tolerancePolicies)
        .values({
          organizationId,
          name: 'Chính sách mặc định B2B',
          priceTolerancePct: '2.000',
          qtyTolerancePct: '0.000',
          amountToleranceVnd: 50000,
          autoApproveMaxVnd: 0,
          isDefault: true,
        })
        .returning();
      return mapPolicyRow(created);
    });
  }

  upsertTolerancePolicy(
    input: {
      organizationId: string;
      name: string;
      priceTolerancePct: number;
      qtyTolerancePct: number;
      amountToleranceVnd: number;
      autoApproveMaxVnd: number;
      isDefault: boolean;
      ocrRequiredThreshold?: number;
      exceptionCodes?: string[];
      updatedAt: Date;
    },
    context?: TransactionContext,
  ): Promise<TolerancePolicyRecord> {
    return this.run(async () => {
      const tx = this.transactions.reader(context);
      const existing = (
        await tx
          .select()
          .from(tolerancePolicies)
          .where(and(eq(tolerancePolicies.organizationId, input.organizationId), eq(tolerancePolicies.isDefault, true)))
      )[0];

      if (existing && input.isDefault) {
        const [updated] = await tx
          .update(tolerancePolicies)
          .set({
            name: input.name,
            priceTolerancePct: input.priceTolerancePct.toFixed(3),
            qtyTolerancePct: input.qtyTolerancePct.toFixed(3),
            amountToleranceVnd: input.amountToleranceVnd,
            autoApproveMaxVnd: input.autoApproveMaxVnd,
            ocrRequiredThreshold: input.ocrRequiredThreshold ?? existing.ocrRequiredThreshold,
            exceptionCodes: input.exceptionCodes ?? existing.exceptionCodes,
            updatedAt: new Date(Math.max(input.updatedAt.getTime(), existing.updatedAt.getTime() + 1)),
          })
          .where(eq(tolerancePolicies.id, existing.id))
          .returning();
        return mapPolicyRow(updated);
      }

      if (input.isDefault) {
        await tx
          .update(tolerancePolicies)
          .set({ isDefault: false })
          .where(eq(tolerancePolicies.organizationId, input.organizationId));
      }

      const [created] = await tx
        .insert(tolerancePolicies)
        .values({
          organizationId: input.organizationId,
          name: input.name,
          priceTolerancePct: input.priceTolerancePct.toFixed(3),
          qtyTolerancePct: input.qtyTolerancePct.toFixed(3),
          amountToleranceVnd: input.amountToleranceVnd,
          autoApproveMaxVnd: input.autoApproveMaxVnd,
          ocrRequiredThreshold: input.ocrRequiredThreshold ?? 85,
          exceptionCodes: input.exceptionCodes ?? [],
          isDefault: input.isDefault,
          updatedAt: input.updatedAt,
        })
        .returning();
      return mapPolicyRow(created);
    });
  }

  // --- Purchase Orders & GRNs ---

  private async hydratePurchaseOrders(
    poRows: Array<typeof purchaseOrders.$inferSelect>,
    context?: TransactionContext,
  ): Promise<PurchaseOrderRecord[]> {
    if (poRows.length === 0) return [];
    const poIds = poRows.map(row => row.id);
    const linesQuery = this.transactions
      .reader(context)
      .select()
      .from(poLineItems)
      .where(inArray(poLineItems.purchaseOrderId, poIds))
      .orderBy(asc(poLineItems.lineNo));
    const lines=context?await linesQuery.for('share'):await linesQuery;
    const linesByPo = new Map<string, PurchaseOrderRecord['lineItems']>();
    for (const line of lines) {
      const list = linesByPo.get(line.purchaseOrderId) ?? [];
      list.push({
        id: line.id,
        purchaseOrderId: line.purchaseOrderId,
        lineNo: line.lineNo,
        sku: line.sku,
        description: line.description,
        unit: line.unit,
        quantity: Number(line.quantity),
        unitPriceVnd: Number(line.unitPriceVnd),
        vatRate: Number(line.vatRate),
        lineTotalVnd: Number(line.lineTotalVnd),
      });
      linesByPo.set(line.purchaseOrderId, list);
    }
    return poRows.map(row => ({
      ...row,
      subtotalVnd: Number(row.subtotalVnd),
      vatVnd: Number(row.vatVnd),
      totalVnd: Number(row.totalVnd),
      lineItems: linesByPo.get(row.id) ?? [],
    }));
  }

  listPurchaseOrders(organizationId: string): Promise<PurchaseOrderRecord[]> {
    return this.run(async () => {
      const rows = await this.transactions
        .reader()
        .select()
        .from(purchaseOrders)
        .where(eq(purchaseOrders.organizationId, organizationId))
        .orderBy(desc(purchaseOrders.createdAt));
      return this.hydratePurchaseOrders(rows);
    });
  }

  findPurchaseOrderById(poId: string, context?: TransactionContext): Promise<PurchaseOrderRecord | undefined> {
    return this.run(async () => {
      const query=this.transactions.reader(context).select().from(purchaseOrders).where(eq(purchaseOrders.id,poId));
      const rows=context?await query.for('update'):await query;
      return (await this.hydratePurchaseOrders(rows,context))[0];
    });
  }

  findPurchaseOrderByNumber(organizationId: string, poNumber: string): Promise<PurchaseOrderRecord | undefined> {
    return this.run(async () => {
      const rows = await this.transactions
        .reader()
        .select()
        .from(purchaseOrders)
        .where(and(eq(purchaseOrders.organizationId, organizationId), eq(purchaseOrders.poNumber, poNumber)));
      return (await this.hydratePurchaseOrders(rows))[0];
    });
  }

  createPurchaseOrder(
    input: {
      organizationId: string;
      vendorId: string;
      poNumber: string;
      currency: string;
      subtotalVnd: number;
      vatVnd: number;
      totalVnd: number;
      issuedAt: Date;
      lineItems: Array<{
        lineNo: number;
        sku: string;
        description: string;
        unit: string;
        quantity: number;
        unitPriceVnd: number;
        vatRate: number;
        lineTotalVnd: number;
      }>;
    },
    context?: TransactionContext,
  ): Promise<PurchaseOrderRecord | undefined> {
    return this.run(async () => {
      const tx = this.transactions.reader(context);
      const po = (
        await tx
          .insert(purchaseOrders)
          .values({
            organizationId: input.organizationId,
            vendorId: input.vendorId,
            poNumber: input.poNumber,
            currency: input.currency,
            subtotalVnd: input.subtotalVnd,
            vatVnd: input.vatVnd,
            totalVnd: input.totalVnd,
            issuedAt: input.issuedAt,
          })
          .onConflictDoNothing()
          .returning()
      )[0];
      if (!po) return undefined;

      const insertedLines = await tx
        .insert(poLineItems)
        .values(
          input.lineItems.map(line => ({
            purchaseOrderId: po.id,
            lineNo: line.lineNo,
            sku: line.sku,
            description: line.description,
            unit: line.unit,
            quantity: line.quantity.toFixed(4),
            unitPriceVnd: line.unitPriceVnd,
            vatRate: line.vatRate.toFixed(2),
            lineTotalVnd: line.lineTotalVnd,
          })),
        )
        .returning();

      return {
        ...po,
        subtotalVnd: Number(po.subtotalVnd),
        vatVnd: Number(po.vatVnd),
        totalVnd: Number(po.totalVnd),
        lineItems: insertedLines.map(line => ({
          id: line.id,
          purchaseOrderId: line.purchaseOrderId,
          lineNo: line.lineNo,
          sku: line.sku,
          description: line.description,
          unit: line.unit,
          quantity: Number(line.quantity),
          unitPriceVnd: Number(line.unitPriceVnd),
          vatRate: Number(line.vatRate),
          lineTotalVnd: Number(line.lineTotalVnd),
        })),
      };
    });
  }

  private async hydrateGrns(
    grnRows: Array<typeof goodsReceiptNotes.$inferSelect>,
    context?: TransactionContext,
  ): Promise<GrnRecord[]> {
    if (grnRows.length === 0) return [];
    const grnIds = grnRows.map(row => row.id);
    const linesQuery = this.transactions
      .reader(context)
      .select()
      .from(grnLineItems)
      .where(inArray(grnLineItems.grnId, grnIds))
      .orderBy(asc(grnLineItems.lineNo));
    const lines=context?await linesQuery.for('share'):await linesQuery;
    const linesByGrn = new Map<string, GrnRecord['lineItems']>();
    for (const line of lines) {
      const list = linesByGrn.get(line.grnId) ?? [];
      list.push({
        id: line.id,
        grnId: line.grnId,
        poLineItemId: line.poLineItemId,
        lineNo: line.lineNo,
        description: line.description,
        receivedQty: Number(line.receivedQty),
        unit: line.unit,
      });
      linesByGrn.set(line.grnId, list);
    }
    return grnRows.map(row => ({
      ...row,
      lineItems: linesByGrn.get(row.id) ?? [],
    }));
  }

  listGrns(organizationId: string): Promise<GrnRecord[]> {
    return this.run(async () => {
      const rows = await this.transactions
        .reader()
        .select()
        .from(goodsReceiptNotes)
        .where(eq(goodsReceiptNotes.organizationId, organizationId))
        .orderBy(desc(goodsReceiptNotes.createdAt));
      return this.hydrateGrns(rows);
    });
  }

  findGrnById(grnId: string, context?: TransactionContext): Promise<GrnRecord | undefined> {
    return this.run(async () => {
      const query=this.transactions.reader(context).select().from(goodsReceiptNotes).where(eq(goodsReceiptNotes.id,grnId));
      const rows=context?await query.for('update'):await query;
      return (await this.hydrateGrns(rows,context))[0];
    });
  }

  findGrnByPoId(organizationId: string, purchaseOrderId: string): Promise<GrnRecord | undefined> {
    return this.run(async () => {
      const rows = await this.transactions
        .reader()
        .select()
        .from(goodsReceiptNotes)
        .where(
          and(
            eq(goodsReceiptNotes.organizationId, organizationId),
            eq(goodsReceiptNotes.purchaseOrderId, purchaseOrderId),
          ),
        )
        .orderBy(desc(goodsReceiptNotes.createdAt));
      return (await this.hydrateGrns(rows))[0];
    });
  }

  createGrn(
    input: {
      organizationId: string;
      purchaseOrderId: string;
      vendorId: string;
      grnNumber: string;
      warehouse: string;
      receivedAt: Date;
      lineItems: Array<{
        poLineItemId: string | null;
        lineNo: number;
        description: string;
        receivedQty: number;
        unit: string;
      }>;
    },
    context?: TransactionContext,
  ): Promise<GrnRecord | undefined> {
    return this.run(async () => {
      const tx = this.transactions.reader(context);
      const grn = (
        await tx
          .insert(goodsReceiptNotes)
          .values({
            organizationId: input.organizationId,
            purchaseOrderId: input.purchaseOrderId,
            vendorId: input.vendorId,
            grnNumber: input.grnNumber,
            warehouse: input.warehouse,
            receivedAt: input.receivedAt,
          })
          .onConflictDoNothing()
          .returning()
      )[0];
      if (!grn) return undefined;

      const insertedLines = await tx
        .insert(grnLineItems)
        .values(
          input.lineItems.map(line => ({
            grnId: grn.id,
            poLineItemId: line.poLineItemId,
            lineNo: line.lineNo,
            description: line.description,
            receivedQty: line.receivedQty.toFixed(4),
            unit: line.unit,
          })),
        )
        .returning();

      return {
        ...grn,
        lineItems: insertedLines.map(line => ({
          id: line.id,
          grnId: line.grnId,
          poLineItemId: line.poLineItemId,
          lineNo: line.lineNo,
          description: line.description,
          receivedQty: Number(line.receivedQty),
          unit: line.unit,
        })),
      };
    });
  }

  // --- Bundles & Documents ---

  listBundles(
    organizationId: string,
    filters?: { vendorId?: string; status?: BundleStatus },
  ): Promise<BundleRecord[]> {
    return this.run(async () => {
      const conditions = [eq(reconciliationBundles.organizationId, organizationId)];
      if (filters?.vendorId) conditions.push(eq(reconciliationBundles.vendorId, filters.vendorId));
      if (filters?.status) conditions.push(eq(reconciliationBundles.status, filters.status));

      const rows = await this.transactions
        .reader()
        .select({
          bundle: reconciliationBundles,
          vendorName: vendors.name,
        })
        .from(reconciliationBundles)
        .leftJoin(vendors, eq(reconciliationBundles.vendorId, vendors.id))
        .where(and(...conditions))
        .orderBy(desc(reconciliationBundles.createdAt));

      return rows.map(row => mapBundleRow(row.bundle, row.vendorName ?? undefined));
    });
  }

  async listWorkEvidence(organizationId: string, bundleIds: string[]) {
    if (!bundleIds.length) return { documents: [], matches: [], threads: [], purchaseOrders: [], grns: [] };
    const db = this.transactions.reader();
    const [docs, matches, threads, messages, purchaseOrders, grns] = await Promise.all([
      db.select().from(reconciliationDocuments).where(and(eq(reconciliationDocuments.organizationId, organizationId), inArray(reconciliationDocuments.bundleId, bundleIds))),
      db.select().from(matchResults).where(and(eq(matchResults.organizationId, organizationId), inArray(matchResults.bundleId, bundleIds))),
      db.select().from(clarificationThreads).where(and(eq(clarificationThreads.organizationId, organizationId), inArray(clarificationThreads.bundleId, bundleIds))),
      db.select({ message: clarificationMessages }).from(clarificationMessages).innerJoin(clarificationThreads, eq(clarificationMessages.threadId, clarificationThreads.id)).where(and(eq(clarificationThreads.organizationId, organizationId), inArray(clarificationThreads.bundleId, bundleIds))),
      this.listPurchaseOrders(organizationId), this.listGrns(organizationId),
    ]);
    return {
      documents: docs.map(row => ({ ...row, docType: row.docType as DocType, extractionStatus: row.extractionStatus as ExtractionStatus, storageBackend: row.storageBackend as 'local' | 's3' })),
      matches: matches.map(row => ({ ...row, overallStatus: row.overallStatus as OverallMatchStatus })),
      threads: threads.map(row => ({ ...row, status: row.status as ClarificationThreadRecord['status'], messages: messages.filter(m => m.message.threadId === row.id).map(m => m.message) })),
      purchaseOrders, grns,
    };
  }

  findBundleRawById(bundleId: string, lockForUpdate?: TransactionContext): Promise<BundleRecord | undefined> {
    return this.run(async () => {
      const query = this.transactions.reader(lockForUpdate)
        .select()
        .from(reconciliationBundles)
        .where(eq(reconciliationBundles.id, bundleId));
      const [row] = await (lockForUpdate ? query.for('update') : query);
      return row ? mapBundleRow(row) : undefined;
    });
  }

  async getBundleDetail(bundleId: string, context?: TransactionContext): Promise<BundleDetailRecord | undefined> {
    return this.run(async () => {
      const db = this.transactions.reader(context);
      const bundleRow = (
        await db.select().from(reconciliationBundles).where(eq(reconciliationBundles.id, bundleId))
      )[0];
      if (!bundleRow) return undefined;

      const [vendorRow, poRow, grnRow, docs, lines, matchRow, threads] = await Promise.all([
        db.select().from(vendors).where(eq(vendors.id, bundleRow.vendorId)).then(r => r[0]),
        bundleRow.purchaseOrderId
          ? db.select().from(purchaseOrders).where(eq(purchaseOrders.id, bundleRow.purchaseOrderId))
          : Promise.resolve([]),
        bundleRow.grnId
          ? db.select().from(goodsReceiptNotes).where(eq(goodsReceiptNotes.id, bundleRow.grnId))
          : Promise.resolve([]),
        db
          .select()
          .from(reconciliationDocuments)
          .where(eq(reconciliationDocuments.bundleId, bundleId))
          .orderBy(asc(reconciliationDocuments.createdAt)),
        db
          .select()
          .from(invoiceLineItems)
          .where(eq(invoiceLineItems.bundleId, bundleId))
          .orderBy(asc(invoiceLineItems.lineNo)),
        db
          .select()
          .from(matchResults)
          .where(eq(matchResults.bundleId, bundleId))
          .then(r => r[0]),
        db
          .select()
          .from(clarificationThreads)
          .where(eq(clarificationThreads.bundleId, bundleId))
          .orderBy(asc(clarificationThreads.createdAt)),
      ]);

      const [hydratedPo, hydratedGrn] = await Promise.all([
        this.hydratePurchaseOrders(poRow, context),
        this.hydrateGrns(grnRow, context),
      ]);

      const threadIds = threads.map(t => t.id);
      const msgs =
        threadIds.length > 0
          ? await db
              .select()
              .from(clarificationMessages)
              .where(inArray(clarificationMessages.threadId, threadIds))
              .orderBy(asc(clarificationMessages.createdAt))
          : [];
      const msgsByThread = new Map<string, ClarificationMessageRecord[]>();
      for (const msg of msgs) {
        const list = msgsByThread.get(msg.threadId) ?? [];
        list.push(msg);
        msgsByThread.set(msg.threadId, list);
      }

      const mappedDocs: DocumentRecord[] = docs.map(doc => ({
        id: doc.id,
        organizationId: doc.organizationId,
        bundleId: doc.bundleId,
        docType: doc.docType as DocType,
        filename: doc.filename,
        mimeType: doc.mimeType,
        byteSize: doc.byteSize,
        sha256: doc.sha256,
        storageKey: doc.storageKey,
        storageBackend: doc.storageBackend === 's3' ? 's3' : 'local',
        extractionStatus: doc.extractionStatus as ExtractionStatus,
        extractionProvider: doc.extractionProvider,
        ocrPayload: doc.ocrPayload ?? null,
        boundingBoxes: Array.isArray(doc.boundingBoxes) ? doc.boundingBoxes : [],
        xmlParsedFields: doc.xmlParsedFields ?? null,
        editedFields: doc.editedFields ?? null,
        createdAt: doc.createdAt,
      }));

      const mappedLines: InvoiceLineItemRecord[] = lines.map(line => ({
        id: line.id,
        bundleId: line.bundleId,
        organizationId: line.organizationId,
        lineNo: line.lineNo,
        description: line.description,
        unit: line.unit,
        quantity: Number(line.quantity),
        unitPriceVnd: Number(line.unitPriceVnd),
        vatRate: Number(line.vatRate),
        vatAmountVnd: Number(line.vatAmountVnd),
        lineTotalVnd: Number(line.lineTotalVnd),
        confidence: Number(line.confidence),
        matchedPoLineId: line.matchedPoLineId,
        matchedGrnLineId: line.matchedGrnLineId,
        semanticScore: line.semanticScore !== null ? Number(line.semanticScore) : null,
        matchExplanation: line.matchExplanation,
      }));

      const mappedMatch: MatchResultRecord | null = matchRow
        ? {
            id: matchRow.id,
            bundleId: matchRow.bundleId,
            organizationId: matchRow.organizationId,
            overallStatus: matchRow.overallStatus as OverallMatchStatus,
            threeWaySummary: matchRow.threeWaySummary,
            discrepancies: Array.isArray(matchRow.discrepancies) ? matchRow.discrepancies : [],
            fraudFindings: Array.isArray(matchRow.fraudFindings) ? matchRow.fraudFindings : [],
            semanticMatches: Array.isArray(matchRow.semanticMatches) ? matchRow.semanticMatches : [],
            aiTriageSummary: matchRow.aiTriageSummary,
            aiDraftClarification: matchRow.aiDraftClarification,
            pipelineTrace: Array.isArray(matchRow.pipelineTrace) ? matchRow.pipelineTrace : [],
            computedAt: matchRow.computedAt,
          }
        : null;

      return {
        bundle: mapBundleRow(bundleRow, vendorRow?.name),
        vendor: vendorRow
          ? { ...vendorRow, status: vendorRow.status === 'suspended' ? 'suspended' : 'active' }
          : null,
        purchaseOrder: hydratedPo[0] ?? null,
        grn: hydratedGrn[0] ?? null,
        documents: mappedDocs,
        lineItems: mappedLines,
        matchResult: mappedMatch,
        clarifications: threads.map(thread => ({
          ...thread,
          status:
            thread.status === 'vendor_replied'
              ? 'vendor_replied'
              : thread.status === 'resolved'
                ? 'resolved'
                : 'open',
          messages: msgsByThread.get(thread.id) ?? [],
        })),
      };
    });
  }

  findDocumentById(documentId: string): Promise<{ document: DocumentRecord; bundle: BundleRecord } | undefined> {
    return this.run(async () => {
      const row = (
        await this.transactions
          .reader()
          .select({
            doc: reconciliationDocuments,
            bundle: reconciliationBundles,
          })
          .from(reconciliationDocuments)
          .innerJoin(reconciliationBundles, eq(reconciliationDocuments.bundleId, reconciliationBundles.id))
          .where(eq(reconciliationDocuments.id, documentId))
      )[0];
      if (!row) return undefined;
      return {
        document: {
          id: row.doc.id,
          organizationId: row.doc.organizationId,
          bundleId: row.doc.bundleId,
          docType: row.doc.docType as DocType,
          filename: row.doc.filename,
          mimeType: row.doc.mimeType,
          byteSize: row.doc.byteSize,
          sha256: row.doc.sha256,
          storageKey: row.doc.storageKey,
          storageBackend: row.doc.storageBackend === 's3' ? 's3' : 'local',
          extractionStatus: row.doc.extractionStatus as ExtractionStatus,
          extractionProvider: row.doc.extractionProvider,
          ocrPayload: row.doc.ocrPayload ?? null,
          boundingBoxes: Array.isArray(row.doc.boundingBoxes) ? row.doc.boundingBoxes : [],
          xmlParsedFields: row.doc.xmlParsedFields ?? null,
          editedFields: row.doc.editedFields ?? null,
          createdAt: row.doc.createdAt,
        },
        bundle: mapBundleRow(row.bundle),
      };
    });
  }

  findExistingDuplicateInputs(
    organizationId: string,
    excludeLineageBundleIds: string[],
  ): Promise<{ existingInvoiceKeys: string[]; existingDocHashes: string[] }> {
    return this.run(async () => {
      const conditions = [
        eq(reconciliationBundles.organizationId, organizationId),
        notInArray(reconciliationBundles.status, ['rejected']),
      ];
      if (excludeLineageBundleIds.length > 0) {
        conditions.push(notInArray(reconciliationBundles.id, excludeLineageBundleIds));
      }
      const bundles = await this.transactions
        .reader()
        .select({
          id: reconciliationBundles.id,
          vendorTaxCode: reconciliationBundles.vendorTaxCode,
          invoiceSeries: reconciliationBundles.invoiceSeries,
          invoiceNumber: reconciliationBundles.invoiceNumber,
        })
        .from(reconciliationBundles)
        .where(and(...conditions));

      const existingInvoiceKeys = bundles
        .filter(b => b.vendorTaxCode && b.invoiceNumber)
        .map(b => `${b.vendorTaxCode}|${b.invoiceSeries ?? ''}|${b.invoiceNumber}`);

      const activeIds = bundles.map(b => b.id);
      if (activeIds.length === 0) {
        return { existingInvoiceKeys, existingDocHashes: [] };
      }

      const docs = await this.transactions
        .reader()
        .select({ sha256: reconciliationDocuments.sha256 })
        .from(reconciliationDocuments)
        .where(inArray(reconciliationDocuments.bundleId, activeIds));

      return {
        existingInvoiceKeys,
        existingDocHashes: docs.map(d => d.sha256),
      };
    });
  }

  createBundleAggregate(
    input: Parameters<ReconciliationRepository['createBundleAggregate']>[0],
    context: TransactionContext,
  ): Promise<void> {
    return this.run(async () => {
      const tx = this.transactions.reader(context);
      await tx.insert(reconciliationBundles).values({
        id: input.bundle.id,
        organizationId: input.bundle.organizationId,
        vendorId: input.bundle.vendorId,
        purchaseOrderId: input.bundle.purchaseOrderId,
        grnId: input.bundle.grnId,
        bundleCode: input.bundle.bundleCode,
        version: input.bundle.version,
        parentBundleId: input.bundle.parentBundleId,
        invoiceNumber: input.bundle.invoiceNumber,
        invoiceSeries: input.bundle.invoiceSeries,
        vendorTaxCode: input.bundle.vendorTaxCode,
        status: input.bundle.status,
        riskLevel: input.bundle.riskLevel,
        fieldCorrectionRate: input.bundle.fieldCorrectionRate.toFixed(4),
        ocrEditedFieldsCount: input.bundle.ocrEditedFieldsCount,
        ocrTotalFieldsCount: input.bundle.ocrTotalFieldsCount,
        editedFieldKeys: input.bundle.editedFieldKeys,
        reviewLedger: input.bundle.reviewLedger ?? {},
        submittedBy: input.bundle.submittedBy,
      });

      if (input.documents.length > 0) {
        await tx.insert(reconciliationDocuments).values(
          input.documents.map(doc => ({
            id: doc.id,
            organizationId: doc.organizationId,
            bundleId: doc.bundleId,
            docType: doc.docType,
            filename: doc.filename,
            mimeType: doc.mimeType,
            byteSize: doc.byteSize,
            sha256: doc.sha256,
            storageKey: doc.storageKey,
            storageBackend: doc.storageBackend,
            extractionStatus: doc.extractionStatus,
            extractionProvider: doc.extractionProvider,
            ocrPayload: doc.ocrPayload,
            boundingBoxes: doc.boundingBoxes,
            xmlParsedFields: doc.xmlParsedFields,
            editedFields: doc.editedFields,
          })),
        );
      }

      if (input.lineItems.length > 0) {
        await tx.insert(invoiceLineItems).values(
          input.lineItems.map(line => ({
            bundleId: line.bundleId,
            organizationId: line.organizationId,
            lineNo: line.lineNo,
            description: line.description,
            unit: line.unit,
            quantity: line.quantity.toFixed(4),
            unitPriceVnd: line.unitPriceVnd,
            vatRate: line.vatRate.toFixed(2),
            vatAmountVnd: line.vatAmountVnd,
            lineTotalVnd: line.lineTotalVnd,
            confidence: line.confidence.toFixed(4),
            matchedPoLineId: line.matchedPoLineId,
            matchedGrnLineId: line.matchedGrnLineId,
            semanticScore: line.semanticScore !== null ? line.semanticScore.toFixed(4) : null,
            matchExplanation: line.matchExplanation,
          })),
        );
      }

      await tx.insert(matchResults).values({
        bundleId: input.matchResult.bundleId,
        organizationId: input.matchResult.organizationId,
        overallStatus: input.matchResult.overallStatus,
        threeWaySummary: input.matchResult.threeWaySummary,
        discrepancies: input.matchResult.discrepancies,
        fraudFindings: input.matchResult.fraudFindings,
        semanticMatches: input.matchResult.semanticMatches,
        aiTriageSummary: input.matchResult.aiTriageSummary,
        aiDraftClarification: input.matchResult.aiDraftClarification,
        pipelineTrace: input.matchResult.pipelineTrace,
      });
    });
  }

  updateBundleAfterOcrEdit(
    input: Parameters<ReconciliationRepository['updateBundleAfterOcrEdit']>[0],
    context: TransactionContext,
  ): Promise<void> {
    return this.run(async () => {
      const tx = this.transactions.reader(context);
      await tx
        .update(reconciliationDocuments)
        .set({ editedFields: input.editedFields })
        .where(eq(reconciliationDocuments.id, input.documentId));

      const existingBundle = (
        await tx
          .select({ organizationId: reconciliationBundles.organizationId })
          .from(reconciliationBundles)
          .where(eq(reconciliationBundles.id, input.bundleId))
      )[0];

      await tx
        .update(reconciliationBundles)
        .set({
          status: input.status,
          riskLevel: input.riskLevel,
          invoiceNumber: input.invoiceNumber,
          invoiceSeries: input.invoiceSeries,
          vendorTaxCode: input.vendorTaxCode,
          editedFieldKeys: input.editedFieldKeys,
          ocrEditedFieldsCount: input.ocrEditedFieldsCount,
          ocrTotalFieldsCount: input.ocrTotalFieldsCount,
          fieldCorrectionRate: input.fieldCorrectionRate.toFixed(4),
          updatedAt: input.updatedAt,
        })
        .where(eq(reconciliationBundles.id, input.bundleId));

      if (existingBundle) {
        const currentLines = await tx.select().from(invoiceLineItems).where(eq(invoiceLineItems.bundleId, input.bundleId));
        for (const line of input.lineItems) {
          const values = { description: line.description, unit: line.unit, quantity: line.quantity.toFixed(4), unitPriceVnd: line.unitPriceVnd,
            vatRate: line.vatRate.toFixed(2), vatAmountVnd: line.vatAmountVnd, lineTotalVnd: line.lineTotalVnd,
            confidence: line.confidence.toFixed(4), matchedPoLineId: line.matchedPoLineId, matchedGrnLineId: line.matchedGrnLineId,
            semanticScore: line.semanticScore !== null ? line.semanticScore.toFixed(4) : null, matchExplanation: line.matchExplanation };
          const current = currentLines.find(l => l.lineNo === line.lineNo);
          if (current) await tx.update(invoiceLineItems).set(values).where(eq(invoiceLineItems.id, current.id));
          else await tx.insert(invoiceLineItems).values({ ...values, bundleId: input.bundleId, organizationId: existingBundle.organizationId, lineNo: line.lineNo });
        }
      }

      await tx
        .update(matchResults)
        .set({
          overallStatus: input.matchResult.overallStatus,
          threeWaySummary: input.matchResult.threeWaySummary,
          discrepancies: input.matchResult.discrepancies,
          fraudFindings: input.matchResult.fraudFindings,
          semanticMatches: input.matchResult.semanticMatches,
          aiTriageSummary: input.matchResult.aiTriageSummary,
          aiDraftClarification: input.matchResult.aiDraftClarification,
          pipelineTrace: input.matchResult.pipelineTrace,
          computedAt: input.updatedAt,
        })
        .where(eq(matchResults.bundleId, input.bundleId));
    });
  }

  proposeBundleApproval(
    bundleId: string,
    proposedBy: string,
    now: Date,
    context: TransactionContext,
  ): Promise<void> {
    return this.run(async () => {
      await this.transactions
        .reader(context)
        .update(reconciliationBundles)
        .set({
          status: 'proposed_approval',
          proposedBy,
          proposedAt: now,
          updatedAt: now,
        })
        .where(eq(reconciliationBundles.id, bundleId));
    });
  }

  decideBundle(
    input: {
      bundleId: string;
      status: 'approved' | 'rejected' | 'overridden';
      decidedBy: string;
      decisionReason: string | null;
      decidedAt: Date;
    },
    context: TransactionContext,
  ): Promise<void> {
    return this.run(async () => {
      await this.transactions
        .reader(context)
        .update(reconciliationBundles)
        .set({
          status: input.status,
          decidedBy: input.decidedBy,
          decisionReason: input.decisionReason,
          decidedAt: input.decidedAt,
          updatedAt: input.decidedAt,
        })
        .where(eq(reconciliationBundles.id, input.bundleId));
    });
  }

  // --- Clarifications ---

  createClarificationThread(
    input: {
      bundleId: string;
      organizationId: string;
      invoiceLineItemId: string | null;
      subject: string;
      createdBy: string;
      authorRole: string;
      body: string;
      isAiDraft: boolean;
      now: Date;
    },
    context: TransactionContext,
  ): Promise<ClarificationThreadRecord> {
    return this.run(async () => {
      const tx = this.transactions.reader(context);
      const [thread] = await tx
        .insert(clarificationThreads)
        .values({
          bundleId: input.bundleId,
          organizationId: input.organizationId,
          invoiceLineItemId: input.invoiceLineItemId,
          subject: input.subject,
          status: 'open',
          createdBy: input.createdBy,
          createdAt: input.now,
          updatedAt: input.now,
        })
        .returning();

      const [message] = await tx
        .insert(clarificationMessages)
        .values({
          threadId: thread.id,
          organizationId: input.organizationId,
          authorId: input.createdBy,
          authorRole: input.authorRole,
          body: input.body,
          isAiDraft: input.isAiDraft,
          createdAt: input.now,
        })
        .returning();

      return {
        ...thread,
        status: 'open',
        messages: [message],
      };
    });
  }

  findClarificationThreadById(
    threadId: string,
  ): Promise<{ thread: ClarificationThreadRecord; bundle: BundleRecord } | undefined> {
    return this.run(async () => {
      const row = (
        await this.transactions
          .reader()
          .select({
            thread: clarificationThreads,
            bundle: reconciliationBundles,
          })
          .from(clarificationThreads)
          .innerJoin(reconciliationBundles, eq(clarificationThreads.bundleId, reconciliationBundles.id))
          .where(eq(clarificationThreads.id, threadId))
      )[0];
      if (!row) return undefined;

      const msgs = await this.transactions
        .reader()
        .select()
        .from(clarificationMessages)
        .where(eq(clarificationMessages.threadId, threadId))
        .orderBy(asc(clarificationMessages.createdAt));

      return {
        thread: {
          ...row.thread,
          status:
            row.thread.status === 'vendor_replied'
              ? 'vendor_replied'
              : row.thread.status === 'resolved'
                ? 'resolved'
                : 'open',
          messages: msgs,
        },
        bundle: mapBundleRow(row.bundle),
      };
    });
  }

  addClarificationMessage(
    input: {
      threadId: string;
      organizationId: string;
      authorId: string;
      authorRole: string;
      body: string;
      nextThreadStatus: 'open' | 'vendor_replied' | 'resolved';
      now: Date;
    },
    context: TransactionContext,
  ): Promise<{ message: ClarificationMessageRecord; thread: ClarificationThreadRecord }> {
    return this.run(async () => {
      const tx = this.transactions.reader(context);
      const [message] = await tx
        .insert(clarificationMessages)
        .values({
          threadId: input.threadId,
          organizationId: input.organizationId,
          authorId: input.authorId,
          authorRole: input.authorRole,
          body: input.body,
          isAiDraft: false,
          createdAt: input.now,
        })
        .returning();

      const [thread] = await tx
        .update(clarificationThreads)
        .set({
          status: input.nextThreadStatus,
          updatedAt: input.now,
        })
        .where(eq(clarificationThreads.id, input.threadId))
        .returning();

      const allMsgs = await tx
        .select()
        .from(clarificationMessages)
        .where(eq(clarificationMessages.threadId, input.threadId))
        .orderBy(asc(clarificationMessages.createdAt));

      return {
        message,
        thread: {
          ...thread,
          status: input.nextThreadStatus,
          messages: allMsgs,
        },
      };
    });
  }

  // --- Hash-Chained Audit Events & Metrics ---

  appendAuditEvent(input: AppendAuditEventInput, context: TransactionContext): Promise<AuditEventRecord> {
    return this.run(async () => {
      const tx = this.transactions.reader(context);
      const last = (
        await tx
          .select({ seq: auditEvents.seq, eventHash: auditEvents.eventHash })
          .from(auditEvents)
          .where(eq(auditEvents.organizationId, input.organizationId))
          .orderBy(desc(auditEvents.seq))
          .limit(1)
          .for('update')
      )[0];

      const seq = (last?.seq ?? 0) + 1;
      const prevHash = last?.eventHash ?? GENESIS_PREV_HASH;
      const createdAt = input.createdAt ?? new Date();
      const eventHash = computeAuditEventHash({
        organizationId: input.organizationId,
        seq,
        bundleId: input.bundleId,
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        payload: input.payload ?? {},
        prevHash,
        createdAtIso: createdAt.toISOString(),
      });

      const [inserted] = await tx
        .insert(auditEvents)
        .values({
          organizationId: input.organizationId,
          seq,
          bundleId: input.bundleId,
          actorId: input.actorId,
          actorRole: input.actorRole,
          action: input.action,
          targetType: input.targetType,
          targetId: input.targetId,
          payload: input.payload ?? {},
          prevHash,
          eventHash,
          createdAt,
        })
        .returning();

      return mapAuditRow(inserted);
    });
  }

  listAuditEvents(organizationId: string, order: 'asc' | 'desc' = 'desc'): Promise<AuditEventRecord[]> {
    return this.run(async () => {
      const rows = await this.transactions
        .reader()
        .select()
        .from(auditEvents)
        .where(eq(auditEvents.organizationId, organizationId))
        .orderBy(order === 'asc' ? asc(auditEvents.seq) : desc(auditEvents.seq));
      return rows.map(mapAuditRow);
    });
  }

  getPipelineMetrics(organizationId: string): Promise<PipelineMetrics> {
    return this.run(async () => {
      const db = this.transactions.reader();
      const [allBundles, allMatches] = await Promise.all([
        db
          .select()
          .from(reconciliationBundles)
          .where(eq(reconciliationBundles.organizationId, organizationId)),
        db
          .select({
            match: matchResults,
            bundleCode: reconciliationBundles.bundleCode,
            bundleStatus: reconciliationBundles.status,
          })
          .from(matchResults)
          .innerJoin(reconciliationBundles, eq(matchResults.bundleId, reconciliationBundles.id))
          .where(eq(matchResults.organizationId, organizationId))
          .orderBy(desc(matchResults.computedAt)),
      ]);

      const bundles = allBundles.filter(b => !b.reviewLedger?.revocation && !b.reviewLedger?.supersededBy);
      const activeIds = new Set(bundles.map(b => b.id));
      const matches = allMatches.filter(m => activeIds.has(m.match.bundleId));
      const queueCounts: PipelineMetrics['queueCounts'] = {
        uploaded: 0,
        processing: 0,
        needs_review: 0,
        discrepancy: 0,
        fraud_flagged: 0,
        proposed_approval: 0,
        approved: 0,
        rejected: 0,
        overridden: 0,
      };
      let totalCorrection = 0;
      for (const b of bundles) {
        const status = b.status as BundleStatus;
        if (status in queueCounts) queueCounts[status] += 1;
        totalCorrection += Number(b.fieldCorrectionRate ?? 0);
      }

      const matchedOrTol = matches.filter(
        m => m.match.overallStatus === 'matched' || m.match.overallStatus === 'tolerance_pass',
      ).length;
      const fraudAlertsCount = matches.filter(
        m =>
          m.bundleStatus === 'fraud_flagged' ||
          (Array.isArray(m.match.fraudFindings) && m.match.fraudFindings.length > 0),
      ).length;
      const approvedTotalVnd = matches
        .filter(m => m.bundleStatus === 'approved' || m.bundleStatus === 'overridden')
        .reduce((sum, m) => sum + Number(m.match.threeWaySummary?.invoiceTotalVnd ?? 0), 0);

      return {
        totalBundles: bundles.length,
        queueCounts,
        autoMatchRate: matches.length > 0 ? Number((matchedOrTol / matches.length).toFixed(4)) : 0,
        avgFieldCorrectionRate:
          bundles.length > 0 ? Number((totalCorrection / bundles.length).toFixed(4)) : 0,
        fraudAlertsCount,
        approvedTotalVnd,
        pipelineLogs: matches.slice(0, 20).map(item => ({
          bundleId: item.match.bundleId,
          bundleCode: item.bundleCode,
          computedAt: item.match.computedAt.toISOString(),
          overallStatus: item.match.overallStatus as OverallMatchStatus,
          steps: Array.isArray(item.match.pipelineTrace) ? item.match.pipelineTrace : [],
        })),
      };
    });
  }

  recordShowcaseEvalSession(
    input: {
      organizationId: string;
      adminEmail: string;
      accountantEmail: string;
      vendorEmail: string;
    },
    context: TransactionContext,
  ): Promise<void> {
    return this.run(async () => {
      await this.transactions.reader(context).insert(showcaseEvalSessions).values(input);
    });
  }
}
