import { HttpReconciliationAgentClient } from '../src/modules/reconciliation/infrastructure/agent-client';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AdmZip from 'adm-zip';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type {
  BundleStatus,
  OverallMatchStatus,
  PipelineMetrics,
} from '@pyneath/contracts';
import { AppModule } from '../src/app.module';
import { API_CONFIG, readApiConfig } from '../src/platform/config/api-config';
import { configureHttp } from '../src/platform/http/configure-http';
import { UNIT_OF_WORK, type TransactionContext, type UnitOfWork } from '../src/shared/kernel/unit-of-work';
import { PostgresUnitOfWork } from '../src/platform/database/postgres-unit-of-work';
import {
  ACCOUNT_PROVISIONING,
  type AccountProvisioning,
} from '../src/modules/identity/application/account.ports';
import {
  IDENTITY_REPOSITORY,
  type CreateOrgAndAdminInput,
  type CreateOrgUserInput,
  type IdentityRepository,
} from '../src/modules/identity/application/identity.ports';
import type {
  AccountIdentity,
  AccountRecord,
  AccountRole,
  AccountStatus,
  AdminUserRecord,
  SessionRecord,
} from '../src/modules/identity/domain/identity';
import { hashPassword } from '../src/modules/identity/infrastructure/password';
import {
  RECONCILIATION_REPOSITORY,
  AGENT_CLIENT,
  type AppendAuditEventInput,
  type BundleDetailRecord,
  type ReconciliationRepository,
} from '../src/modules/reconciliation/application/reconciliation.ports';
import { computeAuditEventHash, GENESIS_PREV_HASH, verifyAuditEventChain } from '../src/modules/reconciliation/domain/hash-chain';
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
} from '../src/modules/reconciliation/domain/reconciliation';
import { HybridDocumentStorage } from '../src/modules/reconciliation/infrastructure/document-storage';
import { SafeAdmZipExtractor } from '../src/modules/reconciliation/infrastructure/zip-extractor';
import { isValidVnTaxCode } from '../src/modules/reconciliation/domain/mst-validator';
import { BusinessError } from '../src/shared/kernel/business-error';

class MemoryUnitOfWork implements UnitOfWork {
  async run<T>(work: (context: TransactionContext) => Promise<T>): Promise<T> {
    return work({} as TransactionContext);
  }
}

class MemoryIdentityAndProvisioning implements IdentityRepository, AccountProvisioning {
  orgs = new Map<string, { id: string; name: string; taxCode: string; isEvaluation: boolean }>();
  users: AccountRecord[] = [];
  sessions = new Map<string, SessionRecord>();
  reconciliationRepo?: MemoryReconciliationRepository;

  async findAccount(email: string) {
    return this.users.find(u => u.email === email);
  }

  async createOrgAndAdmin(input: CreateOrgAndAdminInput): Promise<AccountRecord | undefined> {
    if (await this.findAccount(input.email)) return undefined;
    const orgId = randomUUID();
    this.orgs.set(orgId, { id: orgId, name: input.organizationName, taxCode: input.taxCode, isEvaluation: false });
    const user: AccountRecord = {
      id: randomUUID(),
      email: input.email,
      fullName: input.fullName,
      role: 'admin',
      organizationId: orgId,
      organizationName: input.organizationName,
      vendorId: null,
      passwordHash: input.passwordHash,
      status: 'active',
      createdAt: new Date(),
    };
    this.users.push(user);
    return user;
  }

  async listOrgUsers(organizationId: string): Promise<AdminUserRecord[]> {
    return this.users
      .filter(u => u.organizationId === organizationId)
      .map(({ passwordHash: _p, ...rest }) => rest);
  }

  async createOrgUser(input: CreateOrgUserInput): Promise<AdminUserRecord | undefined> {
    if (await this.findAccount(input.email)) return undefined;
    const org = this.orgs.get(input.organizationId);
    if (!org) return undefined;
    const user: AccountRecord = {
      id: randomUUID(),
      email: input.email,
      fullName: input.fullName,
      role: input.role,
      organizationId: org.id,
      organizationName: org.name,
      vendorId: input.vendorId,
      passwordHash: input.passwordHash,
      status: 'active',
      createdAt: new Date(),
    };
    this.users.push(user);
    const { passwordHash: _p, ...dto } = user;
    return dto;
  }

  async updateOrgUserStatus(orgId: string, userId: string, status: AccountStatus) {
    const user = this.users.find(u => u.id === userId && u.organizationId === orgId);
    if (!user) return undefined;
    user.status = status;
    const { passwordHash: _p, ...dto } = user;
    return dto;
  }

  async updateOrgUserRole(orgId: string, userId: string, role: 'admin' | 'accountant') {
    const user = this.users.find(u => u.id === userId && u.organizationId === orgId);
    if (!user) return undefined;
    user.role = role;
    const { passwordHash: _p, ...dto } = user;
    return dto;
  }

  async vendorBelongsToOrg(organizationId: string, vendorId: string): Promise<boolean> {
    const v = await this.reconciliationRepo?.findVendorById(vendorId);
    return Boolean(v && v.organizationId === organizationId);
  }

  async findSession(tokenHash: string) {
    const session = this.sessions.get(tokenHash);
    if (!session || session.expiresAt <= new Date()) return undefined;
    const owner = this.users.find(u => u.id === session.userId);
    const account = owner && owner.status === 'active'
      ? {
          id: owner.id,
          email: owner.email,
          fullName: owner.fullName,
          role: owner.role,
          organizationId: owner.organizationId,
          organizationName: owner.organizationName,
          vendorId: owner.vendorId,
        }
      : null;
    return { session, account };
  }

  async rotateSession(oldHash: string | undefined, value: SessionRecord) {
    if (oldHash) this.sessions.delete(oldHash);
    this.sessions.set(value.tokenHash, value);
  }

  async revoke(tokenHash: string) {
    this.sessions.delete(tokenHash);
  }

  async deleteAccount(accountId: string) {
    this.users = this.users.filter(u => u.id !== accountId);
  }

  async createOrganization(input: { organizationName: string; taxCode: string; isEvaluation?: boolean }) {
    const organizationId = randomUUID();
    this.orgs.set(organizationId, {
      id: organizationId,
      name: input.organizationName,
      taxCode: input.taxCode,
      isEvaluation: Boolean(input.isEvaluation),
    });
    return { organizationId, organizationName: input.organizationName, taxCode: input.taxCode };
  }

  async createUserInTransaction(input: {
    organizationId: string;
    email: string;
    fullName: string;
    password: string;
    role: AccountRole;
    vendorId: string | null;
  }): Promise<AccountIdentity> {
    const passwordHash = await hashPassword(input.password);
    const created = await this.createOrgUser({
      organizationId: input.organizationId,
      email: input.email,
      fullName: input.fullName,
      passwordHash,
      role: input.role,
      vendorId: input.vendorId,
    });
    if (!created) throw new Error('User conflict');
    return created;
  }

  async listAccountsByIds(accountIds: string[]): Promise<AccountIdentity[]> {
    return this.users.filter(u => accountIds.includes(u.id));
  }

  async listAccountsByRole(organizationId: string, role: AccountRole): Promise<AccountIdentity[]> {
    return this.users.filter(u => u.organizationId === organizationId && u.role === role);
  }
}

class MemoryReconciliationRepository implements ReconciliationRepository {
  async saveReviewLedger(bundleId: string, ledger: import('@pyneath/contracts').ReviewLedger, now: Date, _context: unknown, resetProposal = true) {
    const bundle = this.bundles.find(b => b.id === bundleId)!;
    bundle.reviewLedger = structuredClone(ledger); bundle.updatedAt = now;
    if (resetProposal) { bundle.proposedBy = null; bundle.proposedAt = null; }
  }

  vendors: VendorRecord[] = [];
  bankAccounts: VendorBankAccountRecord[] = [];
  watchlist: MstWatchlistRecord[] = [];
  policies: TolerancePolicyRecord[] = [];
  purchaseOrders: PurchaseOrderRecord[] = [];
  grns: GrnRecord[] = [];
  bundles: BundleRecord[] = [];
  documents: DocumentRecord[] = [];
  lineItems: InvoiceLineItemRecord[] = [];
  matchResults: MatchResultRecord[] = [];
  threads: ClarificationThreadRecord[] = [];
  auditEvents: AuditEventRecord[] = [];
  evalSessions: Array<{ organizationId: string; adminEmail: string; accountantEmail: string; vendorEmail: string }> = [];

  async listVendors(organizationId: string) {
    return this.vendors.filter(v => v.organizationId === organizationId);
  }
  async findVendorById(vendorId: string) {
    return this.vendors.find(v => v.id === vendorId);
  }
  async findVendorByTaxCode(organizationId: string, taxCode: string) {
    return this.vendors.find(v => v.organizationId === organizationId && v.taxCode === taxCode);
  }
  async createVendor(input: { organizationId: string; code: string; name: string; taxCode: string; email: string }) {
    if (this.vendors.some(v => v.organizationId === input.organizationId && v.taxCode === input.taxCode)) {
      return undefined;
    }
    const vendor: VendorRecord = { id: randomUUID(), ...input, status: 'active', createdAt: new Date() };
    this.vendors.push(vendor);
    return vendor;
  }

  async listVendorBankAccounts(organizationId: string, vendorId: string) {
    return this.bankAccounts.filter(b => b.organizationId === organizationId && b.vendorId === vendorId);
  }
  async createVendorBankAccount(input: Omit<VendorBankAccountRecord, 'id' | 'createdAt'>) {
    const acc: VendorBankAccountRecord = { id: randomUUID(), ...input, createdAt: new Date() };
    this.bankAccounts.push(acc);
    return acc;
  }

  async listMstWatchlist(organizationId: string) {
    return this.watchlist.filter(w => w.organizationId === organizationId);
  }
  async createMstWatchlistEntry(input: Omit<MstWatchlistRecord, 'id' | 'createdAt'>) {
    if (this.watchlist.some(w => w.organizationId === input.organizationId && w.taxCode === input.taxCode)) {
      return undefined;
    }
    const entry: MstWatchlistRecord = { id: randomUUID(), ...input, createdAt: new Date() };
    this.watchlist.push(entry);
    return entry;
  }
  async deleteMstWatchlistEntry(organizationId: string, entryId: string) {
    const idx = this.watchlist.findIndex(w => w.id === entryId && w.organizationId === organizationId);
    if (idx < 0) return false;
    this.watchlist.splice(idx, 1);
    return true;
  }

  async listTolerancePolicies(organizationId: string) {
    return this.policies.filter(p => p.organizationId === organizationId);
  }
  async ensureDefaultTolerancePolicy(organizationId: string) {
    const existing = this.policies.find(p => p.organizationId === organizationId);
    if (existing) return existing;
    const created: TolerancePolicyRecord = {
      id: randomUUID(),
      organizationId,
      name: 'Chính sách mặc định B2B',
      priceTolerancePct: 2,
      qtyTolerancePct: 0,
      amountToleranceVnd: 50000,
      autoApproveMaxVnd: 0,
      isDefault: true,
      updatedAt: new Date(),
    };
    this.policies.push(created);
    return created;
  }
  async upsertTolerancePolicy(input: Omit<TolerancePolicyRecord, 'id'>) {
    const existing = this.policies.find(p => p.organizationId === input.organizationId && p.isDefault);
    if (existing && input.isDefault) {
      Object.assign(existing, input);
      return existing;
    }
    const created: TolerancePolicyRecord = { id: randomUUID(), ...input };
    this.policies.push(created);
    return created;
  }

  async listPurchaseOrders(organizationId: string) {
    return this.purchaseOrders.filter(p => p.organizationId === organizationId);
  }
  async findPurchaseOrderById(poId: string) {
    return this.purchaseOrders.find(p => p.id === poId);
  }
  async findPurchaseOrderByNumber(organizationId: string, poNumber: string) {
    return this.purchaseOrders.find(p => p.organizationId === organizationId && p.poNumber === poNumber);
  }
  async createPurchaseOrder(input: Parameters<ReconciliationRepository['createPurchaseOrder']>[0]) {
    if (this.purchaseOrders.some(p => p.organizationId === input.organizationId && p.poNumber === input.poNumber)) {
      return undefined;
    }
    const poId = randomUUID();
    const po: PurchaseOrderRecord = {
      id: poId,
      organizationId: input.organizationId,
      vendorId: input.vendorId,
      poNumber: input.poNumber,
      currency: input.currency,
      subtotalVnd: input.subtotalVnd,
      vatVnd: input.vatVnd,
      totalVnd: input.totalVnd,
      status: 'open',
      issuedAt: input.issuedAt,
      createdAt: new Date(),
      lineItems: input.lineItems.map(line => ({ ...line, id: randomUUID(), purchaseOrderId: poId })),
    };
    this.purchaseOrders.push(po);
    return po;
  }

  async listGrns(organizationId: string) {
    return this.grns.filter(g => g.organizationId === organizationId);
  }
  async findGrnById(grnId: string) {
    return this.grns.find(g => g.id === grnId);
  }
  async findGrnByPoId(organizationId: string, purchaseOrderId: string) {
    return this.grns.find(g => g.organizationId === organizationId && g.purchaseOrderId === purchaseOrderId);
  }
  async createGrn(input: Parameters<ReconciliationRepository['createGrn']>[0]) {
    if (this.grns.some(g => g.organizationId === input.organizationId && g.grnNumber === input.grnNumber)) {
      return undefined;
    }
    const grnId = randomUUID();
    const grn: GrnRecord = {
      id: grnId,
      organizationId: input.organizationId,
      purchaseOrderId: input.purchaseOrderId,
      vendorId: input.vendorId,
      grnNumber: input.grnNumber,
      warehouse: input.warehouse,
      receivedAt: input.receivedAt,
      createdAt: new Date(),
      lineItems: input.lineItems.map(line => ({ ...line, id: randomUUID(), grnId })),
    };
    this.grns.push(grn);
    return grn;
  }

  async listBundles(organizationId: string, filters?: { vendorId?: string; status?: BundleStatus }) {
    return this.bundles.filter(
      b =>
        b.organizationId === organizationId &&
        (!filters?.vendorId || b.vendorId === filters.vendorId) &&
        (!filters?.status || b.status === filters.status),
    );
  }
  async listWorkEvidence(organizationId: string, bundleIds: string[]) {
    const scoped = (item: { organizationId: string; bundleId: string }) => item.organizationId === organizationId && bundleIds.includes(item.bundleId);
    return { documents: this.documents.filter(scoped), matches: this.matchResults.filter(scoped), threads: this.threads.filter(scoped), purchaseOrders: this.purchaseOrders, grns: this.grns };
  }
  async findBundleRawById(bundleId: string) {
    return this.bundles.find(b => b.id === bundleId);
  }
  async getBundleDetail(bundleId: string): Promise<BundleDetailRecord | undefined> {
    const bundle = this.bundles.find(b => b.id === bundleId);
    if (!bundle) return undefined;
    return {
      bundle,
      vendor: this.vendors.find(v => v.id === bundle.vendorId) ?? null,
      purchaseOrder: bundle.purchaseOrderId
        ? (this.purchaseOrders.find(p => p.id === bundle.purchaseOrderId) ?? null)
        : null,
      grn: bundle.grnId ? (this.grns.find(g => g.id === bundle.grnId) ?? null) : null,
      documents: this.documents.filter(d => d.bundleId === bundleId),
      lineItems: this.lineItems.filter(l => l.bundleId === bundleId),
      matchResult: this.matchResults.find(m => m.bundleId === bundleId) ?? null,
      clarifications: this.threads.filter(t => t.bundleId === bundleId),
    };
  }
  async findDocumentById(documentId: string) {
    const document = this.documents.find(d => d.id === documentId);
    if (!document) return undefined;
    const bundle = this.bundles.find(b => b.id === document.bundleId);
    if (!bundle) return undefined;
    return { document, bundle };
  }
  async findExistingDuplicateInputs(organizationId: string, excludeLineageBundleIds: string[]) {
    const active = this.bundles.filter(
      b => b.organizationId === organizationId && b.status !== 'rejected' && !excludeLineageBundleIds.includes(b.id),
    );
    const activeIds = new Set(active.map(b => b.id));
    return {
      existingInvoiceKeys: active
        .filter(b => b.vendorTaxCode && b.invoiceNumber)
        .map(b => `${b.vendorTaxCode}|${b.invoiceSeries ?? ''}|${b.invoiceNumber}`),
      existingDocHashes: this.documents.filter(d => activeIds.has(d.bundleId)).map(d => d.sha256),
    };
  }
  async createBundleAggregate(input: Parameters<ReconciliationRepository['createBundleAggregate']>[0]) {
    const now = new Date();
    const vendor = this.vendors.find(v => v.id === input.bundle.vendorId);
    this.bundles.push({
      ...input.bundle,
      vendorName: vendor?.name,
      proposedBy: null,
      proposedAt: null,
      decidedBy: null,
      decisionReason: null,
      decidedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    for (const doc of input.documents) {
      this.documents.push({ ...doc, createdAt: now });
    }
    for (const line of input.lineItems) {
      this.lineItems.push({ id: randomUUID(), ...line });
    }
    this.matchResults.push({ id: randomUUID(), ...input.matchResult, computedAt: now });
  }
  async updateBundleAfterOcrEdit(input: Parameters<ReconciliationRepository['updateBundleAfterOcrEdit']>[0]) {
    const bundle = this.bundles.find(b => b.id === input.bundleId)!;
    bundle.status = input.status;
    bundle.riskLevel = input.riskLevel;
    bundle.invoiceNumber = input.invoiceNumber;
    bundle.invoiceSeries = input.invoiceSeries;
    bundle.vendorTaxCode = input.vendorTaxCode;
    bundle.editedFieldKeys = input.editedFieldKeys;
    bundle.ocrEditedFieldsCount = input.ocrEditedFieldsCount;
    bundle.ocrTotalFieldsCount = input.ocrTotalFieldsCount;
    bundle.fieldCorrectionRate = input.fieldCorrectionRate;
    bundle.updatedAt = input.updatedAt;

    const doc = this.documents.find(d => d.id === input.documentId)!;
    doc.editedFields = input.editedFields;

    this.lineItems = this.lineItems.filter(l => l.bundleId !== input.bundleId);
    for (const line of input.lineItems) {
      this.lineItems.push({
        id: randomUUID(),
        bundleId: input.bundleId,
        organizationId: bundle.organizationId,
        ...line,
      });
    }
    const match = this.matchResults.find(m => m.bundleId === input.bundleId)!;
    Object.assign(match, input.matchResult, { computedAt: input.updatedAt });
  }
  async proposeBundleApproval(bundleId: string, proposedBy: string, now: Date) {
    const bundle = this.bundles.find(b => b.id === bundleId)!;
    bundle.status = 'proposed_approval';
    bundle.proposedBy = proposedBy;
    bundle.proposedAt = now;
    bundle.updatedAt = now;
  }
  async decideBundle(input: {
    bundleId: string;
    status: 'approved' | 'rejected' | 'overridden';
    decidedBy: string;
    decisionReason: string | null;
    decidedAt: Date;
  }) {
    const bundle = this.bundles.find(b => b.id === input.bundleId)!;
    bundle.status = input.status;
    bundle.decidedBy = input.decidedBy;
    bundle.decisionReason = input.decisionReason;
    bundle.decidedAt = input.decidedAt;
    bundle.updatedAt = input.decidedAt;
  }
  async createClarificationThread(input: Parameters<ReconciliationRepository['createClarificationThread']>[0]) {
    const threadId = randomUUID();
    const message: ClarificationMessageRecord = {
      id: randomUUID(),
      threadId,
      organizationId: input.organizationId,
      authorId: input.createdBy,
      authorRole: input.authorRole,
      body: input.body,
      isAiDraft: input.isAiDraft,
      createdAt: input.now,
    };
    const thread: ClarificationThreadRecord = {
      id: threadId,
      bundleId: input.bundleId,
      organizationId: input.organizationId,
      invoiceLineItemId: input.invoiceLineItemId,
      subject: input.subject,
      status: 'open',
      createdBy: input.createdBy,
      createdAt: input.now,
      updatedAt: input.now,
      messages: [message],
    };
    this.threads.push(thread);
    return thread;
  }
  async findClarificationThreadById(threadId: string) {
    const thread = this.threads.find(t => t.id === threadId);
    if (!thread) return undefined;
    const bundle = this.bundles.find(b => b.id === thread.bundleId);
    if (!bundle) return undefined;
    return { thread, bundle };
  }
  async addClarificationMessage(input: Parameters<ReconciliationRepository['addClarificationMessage']>[0]) {
    const thread = this.threads.find(t => t.id === input.threadId)!;
    const message: ClarificationMessageRecord = {
      id: randomUUID(),
      threadId: input.threadId,
      organizationId: input.organizationId,
      authorId: input.authorId,
      authorRole: input.authorRole,
      body: input.body,
      isAiDraft: false,
      createdAt: input.now,
    };
    thread.messages.push(message);
    thread.status = input.nextThreadStatus;
    thread.updatedAt = input.now;
    return { message, thread };
  }
  async appendAuditEvent(input: AppendAuditEventInput): Promise<AuditEventRecord> {
    const orgEvents = this.auditEvents
      .filter(e => e.organizationId === input.organizationId)
      .sort((a, b) => a.seq - b.seq);
    const last = orgEvents[orgEvents.length - 1];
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
    const record: AuditEventRecord = {
      id: randomUUID(),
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
    };
    this.auditEvents.push(record);
    return record;
  }
  async listAuditEvents(organizationId: string, order: 'asc' | 'desc' = 'desc') {
    const list = this.auditEvents.filter(e => e.organizationId === organizationId);
    return list.sort((a, b) => (order === 'asc' ? a.seq - b.seq : b.seq - a.seq));
  }
  async getPipelineMetrics(organizationId: string): Promise<PipelineMetrics> {
    const orgBundles = this.bundles.filter(b => b.organizationId === organizationId);
    const orgMatches = this.matchResults.filter(m => m.organizationId === organizationId);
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
    let corr = 0;
    for (const b of orgBundles) {
      queueCounts[b.status] += 1;
      corr += b.fieldCorrectionRate;
    }
    const matched = orgMatches.filter(m => m.overallStatus === 'matched' || m.overallStatus === 'tolerance_pass').length;
    return {
      totalBundles: orgBundles.length,
      queueCounts,
      autoMatchRate: orgMatches.length ? Number((matched / orgMatches.length).toFixed(4)) : 0,
      avgFieldCorrectionRate: orgBundles.length ? Number((corr / orgBundles.length).toFixed(4)) : 0,
      fraudAlertsCount: orgBundles.filter(b => b.status === 'fraud_flagged').length,
      approvedTotalVnd: orgBundles
        .filter(b => b.status === 'approved' || b.status === 'overridden')
        .reduce((sum, b) => {
          const m = orgMatches.find(item => item.bundleId === b.id);
          return sum + Number(m?.threeWaySummary.invoiceTotalVnd ?? 0);
        }, 0),
      pipelineLogs: orgMatches.map(m => ({
        bundleId: m.bundleId,
        bundleCode: orgBundles.find(b => b.id === m.bundleId)?.bundleCode ?? '',
        computedAt: m.computedAt.toISOString(),
        overallStatus: m.overallStatus as OverallMatchStatus,
        steps: m.pipelineTrace,
      })),
    };
  }
  async recordShowcaseEvalSession(input: {
    organizationId: string;
    adminEmail: string;
    accountantEmail: string;
    vendorEmail: string;
  }) {
    this.evalSessions.push(input);
  }
}

const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<HDon>
  <DLHDon>
    <TTChung><KHHDon>1C26TAA</KHHDon><SHDon>INV-2026-0001</SHDon><NLap>2026-12-10</NLap><DVTTe>VND</DVTTe></TTChung>
    <NDHDon>
      <NBan><Ten>NCC Thông Xanh</Ten><MST>0100109106</MST><STKNHang>19034567890011</STKNHang></NBan>
      <DSHHDVu>
        <HHDVu><STT>1</STT><THHDVu>Giấy in A4</THHDVu><DVTinh>thùng</DVTinh><SLuong>10</SLuong><DGia>450000</DGia><TSuat>10%</TSuat><ThTien>4500000</ThTien><TThue>450000</TThue></HHDVu>
      </DSHHDVu>
      <TToan><TgTCThue>4500000</TgTCThue><TgTThue>450000</TgTThue><TgTTTBSo>4950000</TgTTTBSo></TToan>
    </NDHDon>
  </DLHDon>
  <DSCKS><NBan><Signature><SignatureValue>SIG</SignatureValue></Signature></NBan></DSCKS>
</HDon>`;

test('zip extractor rejects zip-slip traversal, >50 entries, and filters allowed files safely', () => {
  const extractor = new SafeAdmZipExtractor();
  const slipZip = new AdmZip();
  slipZip.addFile('../../etc/passwd', Buffer.from('root'));
  assert.throws(() => extractor.extract(slipZip.toBuffer()), err => err instanceof BusinessError && err.code === 'VALIDATION_FAILED');

  const tooManyZip = new AdmZip();
  for (let i = 0; i < 51; i++) tooManyZip.addFile(`doc-${i}.xml`, Buffer.from('<HDon/>'));
  assert.throws(() => extractor.extract(tooManyZip.toBuffer()), err => err instanceof BusinessError && err.code === 'VALIDATION_FAILED');

  const validZip = new AdmZip();
  validZip.addFile('INV-001.xml', Buffer.from(SAMPLE_XML));
  validZip.addFile('notes.exe', Buffer.from('ignored'));
  const extracted = extractor.extract(validZip.toBuffer());
  assert.equal(extracted.length, 1);
  assert.equal(extracted[0].filename, 'INV-001.xml');
});

test('document storage writes/reads local fallback, computes sha256, and detects S3 configuration', async t => {
  const tempDir = await mkdtemp(join(tmpdir(), 'pyneath-storage-test-'));
  t.after(() => rm(tempDir, { recursive: true, force: true }));

  const localStorage = new HybridDocumentStorage(readApiConfig({ LOCAL_STORAGE_DIR: tempDir }));
  assert.equal(localStorage.isS3Enabled(), false);

  const stored = await localStorage.putObject({
    organizationId: 'org-1',
    bundleId: 'bundle-1',
    filename: 'INV-2026-0001.xml',
    mimeType: 'application/xml',
    content: Buffer.from(SAMPLE_XML),
  });
  assert.equal(stored.storageBackend, 'local');
  assert.match(stored.sha256, /^[a-f0-9]{64}$/);
  const loaded = await localStorage.getObject(stored.storageKey, 'local');
  assert.equal(loaded.toString('utf8'), SAMPLE_XML);
  await assert.rejects(() => localStorage.getObject('../../outside.txt', 'local'));

  const s3Storage = new HybridDocumentStorage(
    readApiConfig({
      S3_ENDPOINT: 'https://s3.example.internal',
      S3_BUCKET: 'pyneath',
      S3_ACCESS_KEY_ID: 'key',
      S3_SECRET_ACCESS_KEY: 'secret',
    }),
  );
  assert.equal(s3Storage.isS3Enabled(), true);
});

test('end-to-end reconciliation API enforces RBAC, Maker-Checker, OCR edit, v1->v2, hash-chain & showcase', async t => {
  const tempDir = await mkdtemp(join(tmpdir(), 'pyneath-api-recon-'));
  t.after(() => rm(tempDir, { recursive: true, force: true }));

  const identityRepo = new MemoryIdentityAndProvisioning();
  const reconRepo = new MemoryReconciliationRepository();
  identityRepo.reconciliationRepo = reconRepo;

  const origin = 'http://127.0.0.1:5173';
  const config = readApiConfig({
    API_WEB_ORIGIN: origin,
    LOCAL_STORAGE_DIR: tempDir,
    API_AGENT_SERVICE_URL: 'http://127.0.0.1:59999', // force deterministic local fallback
  });

  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(API_CONFIG)
    .useValue(config)
    .overrideProvider(IDENTITY_REPOSITORY)
    .useValue(identityRepo)
    .overrideProvider(ACCOUNT_PROVISIONING)
    .useValue(identityRepo)
    .overrideProvider(RECONCILIATION_REPOSITORY)
    .useValue(reconRepo)
    .overrideProvider(AGENT_CLIENT)
    .useValue(new class extends HttpReconciliationAgentClient {
      evaluateBundle(input: Parameters<HttpReconciliationAgentClient['evaluateBundle']>[0]) {
        return super.evaluateBundle({ ...input, requireAuthoritativeEvaluation: false });
      }
    }(config))
    .overrideProvider(UNIT_OF_WORK)
    .useClass(MemoryUnitOfWork)
    .overrideProvider(PostgresUnitOfWork)
    .useClass(MemoryUnitOfWork)
    .compile();

  const app = module.createNestApplication<NestExpressApplication>({ logger: false, bodyParser: false });
  configureHttp(app, config);
  await app.init();
  t.after(() => app.close());
  const server = app.getHttpServer();

  // 1. Public Showcase endpoints & isolated evaluation org
  const scenariosRes = await request(server).get('/api/v1/showcase/scenarios').expect(200);
  assert.equal(scenariosRes.body.scenarios.length, 6);
  await request(server).get('/api/v1/showcase/scenarios/S1_CLEAN_MATCH/download/INV-2026-0001.xml').expect(200);

  // Showcase evaluation-org requires CSRF
  await request(server).post('/api/v1/showcase/evaluation-org').expect(403);
  const anonAgent = request.agent(server);
  const anonSess = await anonAgent.get('/api/v1/auth/session').expect(200);
  const evalOrg = await anonAgent
    .post('/api/v1/showcase/evaluation-org')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anonSess.body.csrfToken)
    .expect(201);
  assert.equal(evalOrg.body.accounts.length, 3);

  const evalAdminCreds = evalOrg.body.accounts.find((a: { role: string }) => a.role === 'admin');
  const evalAccCreds = evalOrg.body.accounts.find((a: { role: string }) => a.role === 'accountant');
  const evalVendorCreds = evalOrg.body.accounts.find((a: { role: string }) => a.role === 'vendor');

  const loginAs = async (email: string, pw: string) => {
    const ag = request.agent(server);
    const s = await ag.get('/api/v1/auth/session').expect(200);
    const res = await ag
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .set('X-XSRF-TOKEN', s.body.csrfToken)
      .send({ email, password: pw })
      .expect(200);
    return { bearer: res.body.bearerToken as string, account: res.body.account as AccountIdentity };
  };

  const adminAuth = await loginAs(evalAdminCreds.email, evalAdminCreds.password);
  const accAuth = await loginAs(evalAccCreds.email, evalAccCreds.password);
  const vendorAuth = await loginAs(evalVendorCreds.email, evalVendorCreds.password);

  // 2. Register a second org + second vendor in eval org to verify strict isolation
  const orgBReg = await anonAgent
    .post('/api/v1/auth/register')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anonSess.body.csrfToken)
    .send({
      organizationName: 'Org B',
      taxCode: '0101245486',
      fullName: 'Org B Admin',
      email: 'orgb@example.test',
      password: 'OrgB-Password-2026!',
    })
    .expect(201);
  const orgBBearer = orgBReg.body.bearerToken as string;

  // Create second admin in Org A to verify Maker-Checker decidedBy !== proposedBy
  const secondAdminRes = await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .send({
      email: 'admin2@eval.pyneath.local',
      fullName: 'Second Admin',
      password: 'Admin2-Password-2026!',
      role: 'admin',
    })
    .expect(201);
  const admin2Auth = await loginAs(secondAdminRes.body.user.email, 'Admin2-Password-2026!');

  // Create second vendor user in Org A
  const allVendorsRes = await request(server)
    .get('/api/v1/reconciliation/vendors')
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .expect(200);
  const secondVendor = allVendorsRes.body.vendors[1];
  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .send({
      email: 'vendor2@eval.pyneath.local',
      fullName: 'Vendor 2',
      password: 'Vendor2-Password-2026!',
      role: 'vendor',
      vendorId: secondVendor.id,
    })
    .expect(201);
  const vendor2Auth = await loginAs('vendor2@eval.pyneath.local', 'Vendor2-Password-2026!');

  // Vendor cannot access Master Data, Audit, or Metrics (403)
  for (const path of [
    '/api/v1/reconciliation/vendors',
    '/api/v1/reconciliation/mst-watchlist',
    '/api/v1/reconciliation/tolerance-policies',
    '/api/v1/reconciliation/purchase-orders',
    '/api/v1/reconciliation/grns',
    '/api/v1/reconciliation/audit-events',
    '/api/v1/reconciliation/metrics',
  ]) {
    await request(server).get(path).set('Authorization', `Bearer ${vendorAuth.bearer}`).expect(403);
  }

  // Accountant can read master data & lazy tolerance policy, but cannot write master data or verify/export audit (403)
  const tolRes = await request(server)
    .get('/api/v1/reconciliation/tolerance-policies')
    .set('Authorization', `Bearer ${accAuth.bearer}`)
    .expect(200);
  assert.equal(tolRes.body.defaultPolicy.priceTolerancePct, 2);
  await request(server)
    .post('/api/v1/reconciliation/vendors')
    .set('Authorization', `Bearer ${accAuth.bearer}`)
    .send({ code: 'V-X', name: 'X Ltd', taxCode: '0100109106', email: 'x@test.local' })
    .expect(403);
  await request(server)
    .post('/api/v1/reconciliation/audit-events/verify')
    .set('Authorization', `Bearer ${accAuth.bearer}`)
    .expect(403);

  // 3. Vendor uploads scanned low-confidence invoice (ignoring spoofed vendorId!)
  const scanRes = await request(server)
    .post('/api/v1/reconciliation/bundles')
    .set('Authorization', `Bearer ${vendorAuth.bearer}`)
    .field('vendorId', secondVendor.id) // spoofed -> server enforces actor.vendorId!
    .attach('files', Buffer.from('SCAN Số hóa đơn: INV-SCAN-1\nMST: 0100109106\nTổng cộng: 4950000'), 'INV-SCAN-1.png')
    .expect(201);
  const scanBundle = scanRes.body.bundle;
  assert.equal(scanBundle.vendorId, vendorAuth.account.vendorId);
  assert.equal(scanBundle.status, 'needs_review');
  const scanDocId = scanBundle.documents[0].id as string;

  // Cross-vendor & cross-tenant isolation on bundle, doc content, and SSE stream!
  await request(server)
    .get(`/api/v1/reconciliation/bundles/${scanBundle.id}`)
    .set('Authorization', `Bearer ${vendor2Auth.bearer}`)
    .expect(403);
  await request(server)
    .get(`/api/v1/reconciliation/bundles/${scanBundle.id}`)
    .set('Authorization', `Bearer ${orgBBearer}`)
    .expect(403);
  await request(server)
    .get(`/api/v1/reconciliation/documents/${scanDocId}/content`)
    .set('Authorization', `Bearer ${vendor2Auth.bearer}`)
    .expect(403);
  await request(server)
    .get(`/api/v1/reconciliation/bundles/${scanBundle.id}/stream`)
    .set('Authorization', `Bearer ${vendor2Auth.bearer}`)
    .expect(403);

  // Valid owner downloads document & reads SSE stream
  const docContent = await request(server)
    .get(`/api/v1/reconciliation/documents/${scanDocId}/content`)
    .set('Authorization', `Bearer ${vendorAuth.bearer}`)
    .expect(200);
  assert.ok(docContent.body.toString().includes('INV-SCAN-1'));

  const sseRes = await request(server)
    .get(`/api/v1/reconciliation/bundles/${scanBundle.id}/stream`)
    .set('Authorization', `Bearer ${accAuth.bearer}`)
    .expect(200);
  assert.match(sseRes.headers['content-type'], /text\/event-stream/);
  assert.match(sseRes.text, /event: done/);

  // 4. Accountant inline OCR edit (idempotent keys & Field Correction Rate)
  const edit1 = await request(server)
    .patch(`/api/v1/reconciliation/bundles/${scanBundle.id}/ocr-fields`)
    .set('Authorization', `Bearer ${accAuth.bearer}`)
    .send({ documentId: scanDocId, expectedUpdatedAt: scanBundle.updatedAt, invoiceNumber: 'INV-SCAN-1-REV' })
    .expect(200);
  assert.equal(edit1.body.bundle.ocrEditedFieldsCount, 1);
  assert.ok(edit1.body.bundle.fieldCorrectionRate > 0);
  assert.equal(edit1.body.bundle.status, 'needs_review');

  // Re-editing the same field does not double-count
  const edit2 = await request(server)
    .patch(`/api/v1/reconciliation/bundles/${scanBundle.id}/ocr-fields`)
    .set('Authorization', `Bearer ${accAuth.bearer}`)
    .send({ documentId: scanDocId, expectedUpdatedAt: edit1.body.bundle.updatedAt, invoiceNumber: 'INV-SCAN-1-REV' })
    .expect(200);
  assert.equal(edit2.body.bundle.ocrEditedFieldsCount, 1);

  // 5. Clarifications (Accountant creates, Vendor replies)
  const threadRes = await request(server)
    .post(`/api/v1/reconciliation/bundles/${scanBundle.id}/clarifications`)
    .set('Authorization', `Bearer ${accAuth.bearer}`)
    .send({ subject: 'Xác nhận bản scan', body: 'Vui lòng xác nhận tổng tiền 4.950.000 VND.' })
    .expect(201);
  const threadId = threadRes.body.thread.id as string;

  async function listedWork(auth: typeof vendorAuth) {
    const response = await request(server).get('/api/v1/reconciliation/bundles')
      .set('Authorization', `Bearer ${auth.bearer}`).expect(200);
    return response.body.bundles as Array<{ id: string; workGroup: string; workReasons: string[] }>;
  }
  const supplierWork = (await listedWork(vendorAuth)).find(b => b.id === scanBundle.id)!;
  assert.equal(supplierWork.workGroup, 'needs_action');
  assert.deepEqual(supplierWork.workReasons, ['reply_required']);
  assert.equal((await listedWork(vendor2Auth)).some(b => b.id === scanBundle.id), false);

  await request(server)
    .post(`/api/v1/reconciliation/clarifications/${threadId}/messages`)
    .set('Authorization', `Bearer ${vendor2Auth.bearer}`)
    .send({ body: 'Hack reply' })
    .expect(403);

  const vendorReply = await request(server)
    .post(`/api/v1/reconciliation/clarifications/${threadId}/messages`)
    .set('Authorization', `Bearer ${vendorAuth.bearer}`)
    .send({ body: 'Xác nhận đúng số tiền.' })
    .expect(201);
  assert.equal(vendorReply.body.thread.status, 'vendor_replied');
  assert.equal((await listedWork(vendorAuth)).find(b => b.id === scanBundle.id)?.workGroup, 'waiting');
  assert.ok((await listedWork(accAuth)).find(b => b.id === scanBundle.id)?.workReasons.includes('response_received'));
  assert.equal((await listedWork({ ...vendorAuth, bearer: orgBBearer })).some(b => b.id === scanBundle.id), false);

  // A new company message hands the task back to the supplier.
  await request(server).post(`/api/v1/reconciliation/clarifications/${threadId}/messages`)
    .set('Authorization', `Bearer ${accAuth.bearer}`).send({ body: 'Vui lòng bổ sung xác nhận.' }).expect(201);
  assert.deepEqual((await listedWork(vendorAuth)).find(b => b.id === scanBundle.id)?.workReasons, ['reply_required']);
  await request(server).post(`/api/v1/reconciliation/clarifications/${threadId}/messages`)
    .set('Authorization', `Bearer ${accAuth.bearer}`).send({ body: 'Đã kiểm tra đầy đủ.', resolve: true }).expect(201);
  assert.equal((await listedWork(vendorAuth)).find(b => b.id === scanBundle.id)?.workGroup, 'waiting');

  // 6. v1 -> v2 resubmission
  const v2Res = await request(server)
    .post('/api/v1/reconciliation/bundles')
    .set('Authorization', `Bearer ${vendorAuth.bearer}`)
    .field('parentBundleId', scanBundle.id)
    .attach('files', Buffer.from(SAMPLE_XML), 'INV-2026-0001.xml')
    .expect(201);
  assert.equal(v2Res.body.bundle.version, 2);
  assert.equal(v2Res.body.bundle.parentBundleId, scanBundle.id);
  assert.equal(v2Res.body.bundle.bundleCode, scanBundle.bundleCode);

  // 7. Admin may propose and self-approve, while evidence remains mandatory.
  const eligible = await reconRepo.getBundleDetail(v2Res.body.bundle.id);
  assert.ok(eligible?.matchResult);
  eligible.bundle.status = 'proposed_approval';
  eligible.bundle.purchaseOrderId = reconRepo.purchaseOrders.find(p => p.organizationId === eligible.bundle.organizationId)!.id;
  eligible.bundle.grnId = reconRepo.grns.find(g => g.organizationId === eligible.bundle.organizationId)!.id;
  eligible.matchResult.overallStatus = 'matched';
  eligible.matchResult.threeWaySummary.withinTolerance = true;
  eligible.matchResult.discrepancies = [];
  eligible.matchResult.fraudFindings = [];
  eligible.documents.forEach(doc => {
    doc.extractionStatus = 'extracted';
    doc.boundingBoxes.forEach(box => { box.needsReview = false; });
  });
  await request(server)
    .post(`/api/v1/reconciliation/bundles/${v2Res.body.bundle.id}/propose-approval`)
    .set('Authorization', `Bearer ${vendorAuth.bearer}`)
    .expect(403);

  await request(server)
    .post(`/api/v1/reconciliation/bundles/${v2Res.body.bundle.id}/propose-approval`)
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .send({ note: 'Đủ điều kiện duyệt' })
    .expect(200);

  // Accountant cannot decide (403)
  await request(server)
    .post(`/api/v1/reconciliation/bundles/${v2Res.body.bundle.id}/decision`)
    .set('Authorization', `Bearer ${accAuth.bearer}`)
    .send({ decision: 'approve' })
    .expect(403);

  // Reject/override still requires >= 5 chars reason (400)
  await request(server)
    .post(`/api/v1/reconciliation/bundles/${v2Res.body.bundle.id}/decision`)
    .set('Authorization', `Bearer ${admin2Auth.bearer}`)
    .send({ decision: 'reject', reason: 'no' })
    .expect(400);

  const decisionPath = `/api/v1/reconciliation/bundles/${v2Res.body.bundle.id}/decision`;
  eligible.bundle.status = 'needs_review';
  eligible.documents[0].boundingBoxes.push({ id: 'pending-review', fieldKey: 'invoiceNumber', page: 1, confidence: .6, text: 'INV', bbox: [0,0,.2,.1], needsReview: true });
  const before = await reconRepo.listAuditEvents(evalOrg.body.organizationId, 'asc');
  for (const decision of ['approve', 'override']) {
    await request(server).post(decisionPath)
      .set('Authorization', `Bearer ${adminAuth.bearer}`)
      .send({ decision, reason: 'Chưa hoàn tất rà soát' }).expect(409);
  }
  assert.equal((await reconRepo.listAuditEvents(evalOrg.body.organizationId, 'asc')).length, before.length);
  eligible.bundle.status = 'proposed_approval';
  eligible.documents[0].boundingBoxes = eligible.documents[0].boundingBoxes.filter(b => b.id !== 'pending-review');
  await request(server).post(decisionPath)
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .send({ decision: 'approve', expectedUpdatedAt: '2020-01-01T00:00:00.000Z' }).expect(409);
  const approvedRes = await request(server).post(decisionPath)
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .send({ decision: 'approve' })
    .expect(200);
  assert.equal(approvedRes.body.bundle.status, 'approved');
  await request(server).post(decisionPath)
    .set('Authorization', `Bearer ${admin2Auth.bearer}`)
    .send({ decision: 'override', reason: 'Không ghi đè quyết định' })
    .expect(409);

  const decisionEvents = await reconRepo.listAuditEvents(evalOrg.body.organizationId, 'asc');
  const lastDecision = [...decisionEvents].reverse().find(e => e.action === 'CHECKER_DECISION');
  assert.ok(lastDecision);
  assert.equal(lastDecision.payload.selfApprovedByAdmin, true);
  assert.equal(lastDecision.payload.approvalMethod, 'self');

  // Direct approval records the absence of a human proposal without fabricating one.
  const directId = randomUUID();
  const direct = { ...eligible.bundle, id: directId, status: 'proposed_approval' as const,
    proposedBy: null, proposedAt: null, decidedBy: null, decidedAt: null };
  reconRepo.bundles.push(direct);
  reconRepo.documents.push(...eligible.documents.map(doc => ({ ...doc, id: randomUUID(), bundleId: directId })));
  reconRepo.matchResults.push({ ...eligible.matchResult, id: randomUUID(), bundleId: directId });
  await request(server).post(`/api/v1/reconciliation/bundles/${directId}/decision`)
    .set('Authorization', `Bearer ${adminAuth.bearer}`).send({ decision: 'approve', reason: 'Hồ sơ đã kiểm tra' }).expect(200);
  const directEvent = (await reconRepo.listAuditEvents(evalOrg.body.organizationId, 'asc')).find(e => e.bundleId === directId && e.action === 'CHECKER_DECISION');
  assert.equal(directEvent?.payload.approvalMethod, 'direct');
  assert.equal(directEvent?.payload.proposedBy, null);

  // 7b. Admin role switching (Accountant <-> Admin) with guards
  const usersListRes = await request(server)
    .get('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .expect(200);
  const accUserRow = usersListRes.body.users.find((u: { role: string }) => u.role === 'accountant');
  const vendorUserRow = usersListRes.body.users.find((u: { role: string }) => u.role === 'vendor');
  const selfAdminRow = usersListRes.body.users.find((u: { email: string }) => u.email === evalAdminCreds.email);
  assert.ok(accUserRow && vendorUserRow && selfAdminRow);

  await request(server)
    .patch(`/api/v1/admin/users/${accUserRow.id}/role`)
    .set('Authorization', `Bearer ${accAuth.bearer}`)
    .send({ role: 'admin' })
    .expect(403);

  await request(server)
    .patch(`/api/v1/admin/users/${selfAdminRow.id}/role`)
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .send({ role: 'accountant' })
    .expect(409);

  await request(server)
    .patch(`/api/v1/admin/users/${vendorUserRow.id}/role`)
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .send({ role: 'accountant' })
    .expect(409);

  const promotedRes = await request(server)
    .patch(`/api/v1/admin/users/${accUserRow.id}/role`)
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .send({ role: 'admin' })
    .expect(200);
  assert.equal(promotedRes.body.user.role, 'admin');

  const demotedRes = await request(server)
    .patch(`/api/v1/admin/users/${accUserRow.id}/role`)
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .send({ role: 'accountant' })
    .expect(200);
  assert.equal(demotedRes.body.user.role, 'accountant');

  // 8. Hash-chained Audit Verification, Export & Metrics
  const verifyRes = await request(server)
    .post('/api/v1/reconciliation/audit-events/verify')
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .expect(200);
  assert.equal(verifyRes.body.result.valid, true);
  assert.ok(verifyRes.body.result.checkedCount >= 5);

  const csvRes = await request(server)
    .get('/api/v1/reconciliation/audit-events/export?format=csv')
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .expect(200);
  assert.match(csvRes.headers['content-type'], /text\/csv/);
  assert.ok(csvRes.text.includes('BUNDLE_SUBMITTED'));

  const metricsRes = await request(server)
    .get('/api/v1/reconciliation/metrics')
    .set('Authorization', `Bearer ${adminAuth.bearer}`)
    .expect(200);
  assert.ok(metricsRes.body.metrics.totalBundles >= 2);
  assert.ok(metricsRes.body.metrics.pipelineLogs.length >= 2);

  // Verify tamper detection on hash chain directly
  const orgEvents = await reconRepo.listAuditEvents(evalOrg.body.organizationId, 'asc');
  assert.equal(verifyAuditEventChain(orgEvents).valid, true);
  const tampered = orgEvents.map((ev, i) => (i === 1 ? { ...ev, action: 'TAMPERED_ACTION' } : ev));
  const broken = verifyAuditEventChain(tampered);
  assert.equal(broken.valid, false);
  assert.equal(broken.brokenAtSeq, 2);

  // 9. Multi-file autoBundle grouping from ZIP
  const multiZip = new AdmZip();
  multiZip.addFile('INV-A.xml', Buffer.from(SAMPLE_XML));
  multiZip.addFile('INV-B.xml', Buffer.from(SAMPLE_XML.replace('INV-2026-0001', 'INV-2026-0099')));
  const autoRes = await request(server)
    .post('/api/v1/reconciliation/bundles')
    .set('Authorization', `Bearer ${vendorAuth.bearer}`)
    .field('autoBundle', 'true')
    .attach('files', multiZip.toBuffer(), 'multi.zip')
    .expect(201);
  assert.equal(autoRes.body.bundles.length, 2);
});

test('official 9-weight VN MST checksum validates Viettel, VNPT, Hoang Lien and rejects invalid check digits', () => {
  assert.equal(isValidVnTaxCode('0100109106'), true);
  assert.equal(isValidVnTaxCode('0100109106-001'), true);
  assert.equal(isValidVnTaxCode('0100684378'), true);
  assert.equal(isValidVnTaxCode('0312345673'), true);
  assert.equal(isValidVnTaxCode('0101245486'), true);
  assert.equal(isValidVnTaxCode('0312456783'), false);
  assert.equal(isValidVnTaxCode('0399999991'), false);
  assert.equal(isValidVnTaxCode('0100109105'), false);
  assert.equal(isValidVnTaxCode('0100109106-000'), false);
});
