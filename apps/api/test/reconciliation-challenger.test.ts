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
import { SafeAdmZipExtractor } from '../src/modules/reconciliation/infrastructure/zip-extractor';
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
    return {
      totalBundles: orgBundles.length,
      queueCounts: {
        uploaded: 0,
        processing: 0,
        needs_review: 0,
        discrepancy: 0,
        fraud_flagged: 0,
        proposed_approval: 0,
        approved: 0,
        rejected: 0,
        overridden: 0,
      },
      autoMatchRate: 0,
      avgFieldCorrectionRate: 0,
      fraudAlertsCount: 0,
      approvedTotalVnd: 0,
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

function buildRawZipWithEntryName(entryName: string, content: Buffer): Buffer {
  const placeholder = 'P'.repeat(entryName.length);
  const zip = new AdmZip();
  zip.addFile(placeholder, content);
  const raw = Buffer.from(zip.toBuffer());
  const target = Buffer.from(placeholder, 'utf8');
  const replacement = Buffer.from(entryName, 'utf8');
  let offset = 0;
  while ((offset = raw.indexOf(target, offset)) !== -1) {
    replacement.copy(raw, offset);
    offset += replacement.length;
  }
  return raw;
}

function buildZipWithSpoofedUncompressedSize(entryName: string, content: Buffer, declaredSize: number): Buffer {
  const zip = new AdmZip();
  zip.addFile(entryName, content);
  const buf = Buffer.from(zip.toBuffer());
  const cdOff = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  assert.ok(cdOff >= 0);
  buf.writeUInt32LE(declaredSize, cdOff + 24);
  return buf;
}

const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<HDon>
  <DLHDon>
    <TTChung><KHHDon>1C26TAA</KHHDon><SHDon>INV-2026-0001</SHDon><NLap>2026-12-10</NLap><DVTTe>VND</DVTTe></TTChung>
    <NDHDon>
      <NBan><Ten>NCC Thông Xanh</Ten><MST>0312456783</MST><STKNHang>19034567890011</STKNHang></NBan>
      <DSHHDVu>
        <HHDVu><STT>1</STT><THHDVu>Giấy in A4</THHDVu><DVTinh>thùng</DVTinh><SLuong>10</SLuong><DGia>450000</DGia><TSuat>10%</TSuat><ThTien>4500000</ThTien><TThue>450000</TThue></HHDVu>
      </DSHHDVu>
      <TToan><TgTCThue>4500000</TgTCThue><TgTThue>450000</TgTThue><TgTTTBSo>4950000</TgTTTBSo></TToan>
    </NDHDon>
  </DLHDon>
  <DSCKS><NBan><Signature><SignatureValue>SIG</SignatureValue></Signature></NBan></DSCKS>
</HDon>`;

test('challenger: raw zip-slip headers (../../etc/passwd, \\..\\..\\evil.xml, C:\\evil.xml) and >30MB uncompressed zip fail with VALIDATION_FAILED', () => {
  const extractor = new SafeAdmZipExtractor();

  for (const evilName of ['../../etc/passwd', '\\..\\..\\evil.xml', 'a/../../evil.xml', 'C:\\evil.xml', 'dir\\..\\evil.xml']) {
    const rawZip = buildRawZipWithEntryName(evilName, Buffer.from('<HDon/>'));
    assert.throws(
      () => extractor.extract(rawZip),
      err => err instanceof BusinessError && err.code === 'VALIDATION_FAILED',
      `Expected VALIDATION_FAILED for zip-slip entry ${evilName}`,
    );
  }

  const bigZip = new AdmZip();
  bigZip.addFile('a.xml', Buffer.alloc(16 * 1024 * 1024, 'A'));
  bigZip.addFile('b.xml', Buffer.alloc(16 * 1024 * 1024, 'B'));
  assert.throws(
    () => extractor.extract(bigZip.toBuffer()),
    err => err instanceof BusinessError && err.code === 'VALIDATION_FAILED',
  );
});

test('challenger REGRESSION: zip with spoofed entry header size throws VALIDATION_FAILED (400), not unhandled RangeError (500)', () => {
  const extractor = new SafeAdmZipExtractor();
  const spoofedZip = buildZipWithSpoofedUncompressedSize('inv.xml', Buffer.from(SAMPLE_XML), 5);
  assert.throws(
    () => extractor.extract(spoofedZip),
    err => err instanceof BusinessError && err.code === 'VALIDATION_FAILED',
    'SafeAdmZipExtractor must convert decompression/header-size mismatch errors into BusinessError(VALIDATION_FAILED)',
  );
});

test('challenger: RBAC, Bearer-vs-CSRF, upload bounds, hash-chain tamper & Maker-Checker invariants', async t => {
  const tempDir = await mkdtemp(join(tmpdir(), 'pyneath-challenger-'));
  t.after(() => rm(tempDir, { recursive: true, force: true }));

  const identityRepo = new MemoryIdentityAndProvisioning();
  const reconRepo = new MemoryReconciliationRepository();
  identityRepo.reconciliationRepo = reconRepo;

  const origin = 'http://127.0.0.1:5173';
  const config = readApiConfig({
    API_WEB_ORIGIN: origin,
    LOCAL_STORAGE_DIR: tempDir,
    API_AGENT_SERVICE_URL: 'http://127.0.0.1:59999',
  });

  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(API_CONFIG).useValue(config)
    .overrideProvider(IDENTITY_REPOSITORY).useValue(identityRepo)
    .overrideProvider(ACCOUNT_PROVISIONING).useValue(identityRepo)
    .overrideProvider(RECONCILIATION_REPOSITORY).useValue(reconRepo)
    .overrideProvider(UNIT_OF_WORK).useClass(MemoryUnitOfWork)
    .overrideProvider(PostgresUnitOfWork).useClass(MemoryUnitOfWork)
    .compile();

  const app = module.createNestApplication<NestExpressApplication>({ logger: false, bodyParser: false });
  configureHttp(app, config);
  await app.init();
  t.after(() => app.close());
  const server = app.getHttpServer();

  const anonAgent = request.agent(server);
  const anonSess = await anonAgent.get('/api/v1/auth/session').expect(200);
  assert.equal('bearerToken' in anonSess.body, false);

  const evalOrg = await anonAgent
    .post('/api/v1/showcase/evaluation-org')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anonSess.body.csrfToken)
    .expect(201);
  const creds = Object.fromEntries(
    (evalOrg.body.accounts as Array<{ role: string; email: string; password: string }>).map(a => [a.role, a]),
  );

  const login = async (email: string, password: string) => {
    const ag = request.agent(server);
    const s = await ag.get('/api/v1/auth/session').expect(200);
    const r = await ag
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .set('X-XSRF-TOKEN', s.body.csrfToken)
      .send({ email, password })
      .expect(200);
    return {
      agent: ag,
      bearer: r.body.bearerToken as string,
      csrf: r.body.csrfToken as string,
      account: r.body.account as AccountIdentity,
      cookie: r.headers['set-cookie'][0].split(';')[0],
    };
  };

  const admin1 = await login(creds.admin.email, creds.admin.password);
  const acc = await login(creds.accountant.email, creds.accountant.password);
  const vendor1 = await login(creds.vendor.email, creds.vendor.password);

  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${admin1.bearer}`)
    .send({ email: 'admin2@eval.pyneath.local', fullName: 'Admin 2', password: 'Admin2-Password-2026!', role: 'admin' })
    .expect(201);
  const admin2 = await login('admin2@eval.pyneath.local', 'Admin2-Password-2026!');

  const vendors = (
    await request(server)
      .get('/api/v1/reconciliation/vendors')
      .set('Authorization', `Bearer ${admin1.bearer}`)
      .expect(200)
  ).body.vendors as VendorRecord[];
  const vendor2Record = vendors[1];

  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${admin1.bearer}`)
    .send({
      email: 'vendor2@eval.pyneath.local',
      fullName: 'Vendor 2',
      password: 'Vendor2-Password-2026!',
      role: 'vendor',
      vendorId: vendor2Record.id,
    })
    .expect(201);
  const vendor2 = await login('vendor2@eval.pyneath.local', 'Vendor2-Password-2026!');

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

  // 1. Unauthenticated -> 401
  for (const path of [
    '/api/v1/admin/users',
    '/api/v1/reconciliation/vendors',
    '/api/v1/reconciliation/bundles',
    '/api/v1/reconciliation/audit-events',
    '/api/v1/reconciliation/metrics',
  ]) {
    await request(server).get(path).expect(401);
  }
  await request(server).post('/api/v1/reconciliation/audit-events/verify').send({}).expect(401);

  // 2. GET /auth/session never emits bearerToken; CSRF enforced; fake Bearer never bypasses CSRF or auth
  const sessWithBearer = await request(server)
    .get('/api/v1/auth/session')
    .set('Authorization', `Bearer ${admin1.bearer}`)
    .expect(200);
  assert.equal('bearerToken' in sessWithBearer.body, false);

  await admin1.agent
    .post('/api/v1/admin/users')
    .set('Origin', origin)
    .send({ email: 'nocsrf@eval.pyneath.local', fullName: 'No CSRF', password: 'Password-123456!', role: 'accountant' })
    .expect(403);
  await admin1.agent
    .post('/api/v1/admin/users')
    .set('Origin', 'https://evil.test')
    .set('X-XSRF-TOKEN', admin1.csrf)
    .send({ email: 'badorigin@eval.pyneath.local', fullName: 'Bad Origin', password: 'Password-123456!', role: 'accountant' })
    .expect(403);

  for (const badAuth of ['Bearer invalid', `Bearer ${'f'.repeat(64)}`, 'Basic dXNlcjpwYXNz']) {
    await request(server)
      .post('/api/v1/admin/users')
      .set('Cookie', admin1.cookie)
      .set('Origin', origin)
      .set('X-XSRF-TOKEN', admin1.csrf)
      .set('Authorization', badAuth)
      .send({ email: 'badauth@eval.pyneath.local', fullName: 'Bad Auth', password: 'Password-123456!', role: 'accountant' })
      .expect(401);
  }

  // 3. Unsupported extensions & oversized JSON
  for (const extFile of ['evil.exe', 'run.sh', 'page.html']) {
    await request(server)
      .post('/api/v1/reconciliation/bundles')
      .set('Authorization', `Bearer ${vendor1.bearer}`)
      .attach('files', Buffer.from('payload'), extFile)
      .expect(400);
  }
  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${admin1.bearer}`)
    .send({ email: 'big@b.com', fullName: 'x'.repeat(270000), password: 'Password-123456!', role: 'accountant' })
    .expect(413);

  // 4. Cross-vendor PO/query & cross-org isolation
  const pos = (
    await request(server)
      .get('/api/v1/reconciliation/purchase-orders')
      .set('Authorization', `Bearer ${admin1.bearer}`)
      .expect(200)
  ).body.purchaseOrders as PurchaseOrderRecord[];
  const vendor2Po = pos.find(p => p.vendorId === vendor2Record.id)!;
  await request(server)
    .post('/api/v1/reconciliation/bundles')
    .set('Authorization', `Bearer ${vendor1.bearer}`)
    .field('purchaseOrderId', vendor2Po.id)
    .attach('files', Buffer.from(SAMPLE_XML), 'INV-1.xml')
    .expect(403);

  const v2Xml = SAMPLE_XML
    .replace('INV-2026-0001', 'INV-V2-999')
    .replace('0312456783', vendor2Record.taxCode)
    .replace('19034567890011', '0071000998877');
  const v2Upload = await request(server)
    .post('/api/v1/reconciliation/bundles')
    .set('Authorization', `Bearer ${vendor2.bearer}`)
    .attach('files', Buffer.from(v2Xml), 'INV-V2.xml')
    .expect(201);
  const v2BundleId = v2Upload.body.bundle.id as string;

  const v1List = await request(server)
    .get(`/api/v1/reconciliation/bundles?vendorId=${vendor2Record.id}`)
    .set('Authorization', `Bearer ${vendor1.bearer}`)
    .expect(200);
  assert.ok((v1List.body.bundles as Array<{ vendorId: string }>).every(b => b.vendorId === vendor1.account.vendorId));

  await request(server)
    .get(`/api/v1/reconciliation/bundles/${v2BundleId}`)
    .set('Authorization', `Bearer ${orgBBearer}`)
    .expect(403);
  await request(server)
    .post(`/api/v1/reconciliation/bundles/${v2BundleId}/decision`)
    .set('Authorization', `Bearer ${orgBBearer}`)
    .send({ decision: 'approve' })
    .expect(403);

  // Accountant forbidden from admin/checker routes
  await request(server).get('/api/v1/admin/users').set('Authorization', `Bearer ${acc.bearer}`).expect(403);
  await request(server).post('/api/v1/reconciliation/audit-events/verify').set('Authorization', `Bearer ${acc.bearer}`).expect(403);
  await request(server)
    .post(`/api/v1/reconciliation/bundles/${v2BundleId}/decision`)
    .set('Authorization', `Bearer ${acc.bearer}`)
    .send({ decision: 'approve' })
    .expect(403);

  // A proposer may still reject with a valid reason.
  await request(server)
    .post(`/api/v1/reconciliation/bundles/${v2BundleId}/propose-approval`)
    .set('Authorization', `Bearer ${admin1.bearer}`)
    .expect(409);
  for (const badDecision of [
    { decision: 'reject' },
    { decision: 'reject', reason: '    ' },
    { decision: 'reject', reason: '1234' },
    { decision: 'override' },
    { decision: 'override', reason: '  12  ' },
    { decision: 'override', reason: 'abcd' },
  ]) {
    await request(server)
      .post(`/api/v1/reconciliation/bundles/${v2BundleId}/decision`)
      .set('Authorization', `Bearer ${admin2.bearer}`)
      .send(badDecision)
      .expect(400);
  }
  await request(server)
    .post(`/api/v1/reconciliation/bundles/${v2BundleId}/decision`)
    .set('Authorization', `Bearer ${admin1.bearer}`)
    .send({ decision: 'reject', reason: 'Valid admin direct reject' })
    .expect(200);

  // Hash-chain 1-char tamper checks
  const events = await reconRepo.listAuditEvents(evalOrg.body.organizationId as string, 'asc');
  assert.equal(verifyAuditEventChain(events).valid, true);
  assert.equal(
    verifyAuditEventChain(events.map((e, i) => (i === 1 ? { ...e, payload: { ...e.payload, _t: 'x' } } : e))).valid,
    false,
  );
  assert.equal(
    verifyAuditEventChain(events.map((e, i) => (i === 1 ? { ...e, seq: 99 } : e))).valid,
    false,
  );
  const flipPrev = (events[1].prevHash[0] === 'a' ? 'b' : 'a') + events[1].prevHash.slice(1);
  assert.equal(
    verifyAuditEventChain(events.map((e, i) => (i === 1 ? { ...e, prevHash: flipPrev } : e))).valid,
    false,
  );
});

test('challenger REGRESSION: direct upload must not store/serve spoofed text/html MIME inline and lied-header zip must return 400 (not 500)', async t => {
  const tempDir = await mkdtemp(join(tmpdir(), 'pyneath-challenger-reg-'));
  t.after(() => rm(tempDir, { recursive: true, force: true }));

  const identityRepo = new MemoryIdentityAndProvisioning();
  const reconRepo = new MemoryReconciliationRepository();
  identityRepo.reconciliationRepo = reconRepo;

  const origin = 'http://127.0.0.1:5173';
  const config = readApiConfig({
    API_WEB_ORIGIN: origin,
    LOCAL_STORAGE_DIR: tempDir,
    API_AGENT_SERVICE_URL: 'http://127.0.0.1:59999',
  });

  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(API_CONFIG).useValue(config)
    .overrideProvider(IDENTITY_REPOSITORY).useValue(identityRepo)
    .overrideProvider(ACCOUNT_PROVISIONING).useValue(identityRepo)
    .overrideProvider(RECONCILIATION_REPOSITORY).useValue(reconRepo)
    .overrideProvider(UNIT_OF_WORK).useClass(MemoryUnitOfWork)
    .overrideProvider(PostgresUnitOfWork).useClass(MemoryUnitOfWork)
    .compile();

  const app = module.createNestApplication<NestExpressApplication>({ logger: false, bodyParser: false });
  configureHttp(app, config);
  await app.init();
  t.after(() => app.close());
  const server = app.getHttpServer();

  const anonAgent = request.agent(server);
  const anonSess = await anonAgent.get('/api/v1/auth/session').expect(200);
  const evalOrg = await anonAgent
    .post('/api/v1/showcase/evaluation-org')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anonSess.body.csrfToken)
    .expect(201);
  const vendorCred = (evalOrg.body.accounts as Array<{ role: string; email: string; password: string }>).find(a => a.role === 'vendor')!;
  const ag = request.agent(server);
  const s = await ag.get('/api/v1/auth/session').expect(200);
  const loginRes = await ag
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', s.body.csrfToken)
    .send({ email: vendorCred.email, password: vendorCred.password })
    .expect(200);
  const vendorBearer = loginRes.body.bearerToken as string;

  // Regression A: Spoofed Content-Type: text/html on allowed .xml upload must NOT be served inline as text/html
  const spoofUpload = await request(server)
    .post('/api/v1/reconciliation/bundles')
    .set('Authorization', `Bearer ${vendorBearer}`)
    .attach('files', Buffer.from('<html><script>alert(1)</script></html>'), {
      filename: 'xss.xml',
      contentType: 'text/html',
    })
    .expect(201);
  const docId = spoofUpload.body.bundle.documents[0].id as string;
  const contentRes = await request(server)
    .get(`/api/v1/reconciliation/documents/${docId}/content`)
    .set('Authorization', `Bearer ${vendorBearer}`)
    .expect(200);
  assert.doesNotMatch(String(contentRes.headers['content-type'] ?? ''), /text\/html/i);

  // Regression B: Crafted zip with lied header size must return 400 VALIDATION_FAILED, not 500 INTERNAL_ERROR
  const liedZip = buildZipWithSpoofedUncompressedSize('inv.xml', Buffer.from(SAMPLE_XML), 5);
  await request(server)
    .post('/api/v1/reconciliation/bundles')
    .set('Authorization', `Bearer ${vendorBearer}`)
    .attach('files', liedZip, 'lied.zip')
    .expect(400);
});
