import { classifyWork } from './work-classification';
import { getApprovalBlockers, getApprovalMethod } from '@pyneath/contracts';
import { randomUUID } from 'node:crypto';
import type {
  BundleStatus,
  ChainVerifyResult,
  CheckerDecisionInput,
  CreateClarificationMessageInput,
  CreateClarificationThreadInput,
  CreateGrnInput,
  CreateMstWatchlistEntryInput,
  CreatePurchaseOrderInput,
  CreateVendorBankAccountInput,
  CreateVendorInput,
  OcrFieldEditInput,
  PipelineMetrics,
  ReconciliationBundleDetail,
  ReconciliationBundleSummary,
  UpsertTolerancePolicyInput,
} from '@pyneath/contracts';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { Clock } from '../../../shared/kernel/clock';
import type { UnitOfWork } from '../../../shared/kernel/unit-of-work';
import type { AccountIdentity } from '../../identity/public-api';
import { verifyAuditEventChain } from '../domain/hash-chain';
import {
  computeFieldCorrectionRate,
  computeOcrTotalFieldsCount,
  inferDocType,
  LINE_ITEM_OCR_EDITABLE_KEYS,
  normalizeBundleStem,
  SCALAR_OCR_EDITABLE_KEYS,
  type AuditEventRecord,
  type BundleRecord,
  type DocumentRecord,
  type GrnRecord,
  type InvoiceLineItemRecord,
  type MstWatchlistRecord,
  type PurchaseOrderRecord,
  type TolerancePolicyRecord,
  type VendorBankAccountRecord,
  type VendorRecord,
} from '../domain/reconciliation';
import { inferMimeTypeFromExtension, isAllowedUploadFilename } from '../domain/zip-rules';
import type {
  AgentClientPort,
  BundleDetailRecord,
  DocumentStoragePort,
  ExtractDocumentOutput,
  ReconciliationEventsPort,
  ReconciliationRepository,
  ZipExtractorPort,
} from './reconciliation.ports';

export interface UploadedFileInput {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}

export interface CreateBundlesCommand {
  vendorId?: string;
  purchaseOrderId?: string;
  grnId?: string;
  parentBundleId?: string;
  autoBundle?: boolean;
  files: UploadedFileInput[];
}

function projectBundleSummary(bundle: BundleRecord): ReconciliationBundleSummary {
  return {
    id: bundle.id,
    organizationId: bundle.organizationId,
    vendorId: bundle.vendorId,
    ...(bundle.vendorName ? { vendorName: bundle.vendorName } : {}),
    purchaseOrderId: bundle.purchaseOrderId,
    grnId: bundle.grnId,
    bundleCode: bundle.bundleCode,
    version: bundle.version,
    parentBundleId: bundle.parentBundleId,
    invoiceNumber: bundle.invoiceNumber,
    invoiceSeries: bundle.invoiceSeries,
    vendorTaxCode: bundle.vendorTaxCode,
    status: bundle.status,
    riskLevel: bundle.riskLevel,
    fieldCorrectionRate: bundle.fieldCorrectionRate,
    ocrEditedFieldsCount: bundle.ocrEditedFieldsCount,
    ocrTotalFieldsCount: bundle.ocrTotalFieldsCount,
    editedFieldKeys: bundle.editedFieldKeys,
    submittedBy: bundle.submittedBy,
    proposedBy: bundle.proposedBy,
    proposedAt: bundle.proposedAt ? bundle.proposedAt.toISOString() : null,
    decidedBy: bundle.decidedBy,
    decisionReason: bundle.decisionReason,
    decidedAt: bundle.decidedAt ? bundle.decidedAt.toISOString() : null,
    createdAt: bundle.createdAt.toISOString(),
    updatedAt: bundle.updatedAt.toISOString(),
  };
}

function projectBundleDetail(detail: BundleDetailRecord): ReconciliationBundleDetail {
  return {
    ...projectBundleSummary(detail.bundle),
    vendor: detail.vendor
      ? {
          ...detail.vendor,
          createdAt: detail.vendor.createdAt.toISOString(),
        }
      : null,
    purchaseOrder: detail.purchaseOrder
      ? {
          ...detail.purchaseOrder,
          issuedAt: detail.purchaseOrder.issuedAt.toISOString(),
          createdAt: detail.purchaseOrder.createdAt.toISOString(),
        }
      : null,
    grn: detail.grn
      ? {
          ...detail.grn,
          receivedAt: detail.grn.receivedAt.toISOString(),
          createdAt: detail.grn.createdAt.toISOString(),
        }
      : null,
    documents: detail.documents.map(doc => ({
      id: doc.id,
      bundleId: doc.bundleId,
      docType: doc.docType,
      filename: doc.filename,
      mimeType: doc.mimeType,
      byteSize: doc.byteSize,
      sha256: doc.sha256,
      storageBackend: doc.storageBackend,
      extractionStatus: doc.extractionStatus,
      extractionProvider: doc.extractionProvider,
      ocrPayload: doc.ocrPayload,
      boundingBoxes: doc.boundingBoxes,
      xmlParsedFields: doc.xmlParsedFields,
      editedFields: doc.editedFields,
      createdAt: doc.createdAt.toISOString(),
    })),
    lineItems: detail.lineItems,
    matchResult: detail.matchResult
      ? {
          ...detail.matchResult,
          computedAt: detail.matchResult.computedAt.toISOString(),
        }
      : null,
    clarifications: detail.clarifications.map(thread => ({
      ...thread,
      createdAt: thread.createdAt.toISOString(),
      updatedAt: thread.updatedAt.toISOString(),
      messages: thread.messages.map(msg => ({
        ...msg,
        createdAt: msg.createdAt.toISOString(),
      })),
    })),
  };
}

function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  return `"${raw.replaceAll('"', '""')}"`;
}

export class ReconciliationService {
  constructor(
    private readonly repository: ReconciliationRepository,
    private readonly storage: DocumentStoragePort,
    private readonly zipExtractor: ZipExtractorPort,
    private readonly agentClient: AgentClientPort,
    private readonly events: ReconciliationEventsPort,
    private readonly transactions: UnitOfWork,
    private readonly clock: Clock,
  ) {}

  private assertAdmin(actor: AccountIdentity): void {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
  }

  private assertAdminOrAccountant(actor: AccountIdentity): void {
    if (actor.role !== 'admin' && actor.role !== 'accountant') throw new BusinessError('FORBIDDEN');
  }

  private assertOrgAccess(actor: AccountIdentity, organizationId: string): void {
    if (actor.organizationId !== organizationId) throw new BusinessError('FORBIDDEN');
  }

  private assertBundleReadAccess(actor: AccountIdentity, bundle: BundleRecord): void {
    this.assertOrgAccess(actor, bundle.organizationId);
    if (actor.role === 'vendor' && (!actor.vendorId || bundle.vendorId !== actor.vendorId)) {
      throw new BusinessError('FORBIDDEN');
    }
  }

  // --- Master Data CRUD ---

  async listVendors(actor: AccountIdentity): Promise<VendorRecord[]> {
    this.assertAdminOrAccountant(actor);
    return this.repository.listVendors(actor.organizationId);
  }

  async createVendor(actor: AccountIdentity, input: CreateVendorInput): Promise<VendorRecord> {
    this.assertAdmin(actor);
    return this.transactions.run(async context => {
      const created = await this.repository.createVendor(
        {
          organizationId: actor.organizationId,
          code: input.code,
          name: input.name,
          taxCode: input.taxCode,
          email: input.email,
        },
        context,
      );
      if (!created) throw new BusinessError('STATE_CONFLICT');
      await this.repository.appendAuditEvent(
        {
          organizationId: actor.organizationId,
          bundleId: null,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'VENDOR_CREATED',
          targetType: 'vendor',
          targetId: created.id,
          payload: { code: created.code, taxCode: created.taxCode, name: created.name },
          createdAt: this.clock.now(),
        },
        context,
      );
      return created;
    });
  }

  async listVendorBankAccounts(actor: AccountIdentity, vendorId: string): Promise<VendorBankAccountRecord[]> {
    this.assertAdminOrAccountant(actor);
    const vendor = await this.repository.findVendorById(vendorId);
    if (!vendor) throw new BusinessError('NOT_FOUND');
    this.assertOrgAccess(actor, vendor.organizationId);
    return this.repository.listVendorBankAccounts(actor.organizationId, vendorId);
  }

  async createVendorBankAccount(
    actor: AccountIdentity,
    vendorId: string,
    input: CreateVendorBankAccountInput,
  ): Promise<VendorBankAccountRecord> {
    this.assertAdmin(actor);
    const vendor = await this.repository.findVendorById(vendorId);
    if (!vendor) throw new BusinessError('NOT_FOUND');
    this.assertOrgAccess(actor, vendor.organizationId);
    const now = this.clock.now();
    return this.transactions.run(async context => {
      const created = await this.repository.createVendorBankAccount(
        {
          organizationId: actor.organizationId,
          vendorId,
          bankName: input.bankName,
          accountNumber: input.accountNumber,
          accountHolder: input.accountHolder,
          isVerified: input.isVerified,
          isPrimary: input.isPrimary,
          verifiedBy: input.isVerified ? actor.id : null,
          verifiedAt: input.isVerified ? now : null,
        },
        context,
      );
      await this.repository.appendAuditEvent(
        {
          organizationId: actor.organizationId,
          bundleId: null,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'VENDOR_BANK_ACCOUNT_ADDED',
          targetType: 'vendor_bank_account',
          targetId: created.id,
          payload: { vendorId, bankName: created.bankName, isVerified: created.isVerified },
          createdAt: now,
        },
        context,
      );
      return created;
    });
  }

  async listMstWatchlist(actor: AccountIdentity): Promise<MstWatchlistRecord[]> {
    this.assertAdminOrAccountant(actor);
    return this.repository.listMstWatchlist(actor.organizationId);
  }

  async createMstWatchlistEntry(
    actor: AccountIdentity,
    input: CreateMstWatchlistEntryInput,
  ): Promise<MstWatchlistRecord> {
    this.assertAdmin(actor);
    return this.transactions.run(async context => {
      const created = await this.repository.createMstWatchlistEntry(
        {
          organizationId: actor.organizationId,
          taxCode: input.taxCode,
          companyName: input.companyName,
          riskLevel: input.riskLevel,
          reason: input.reason,
          createdBy: actor.id,
        },
        context,
      );
      if (!created) throw new BusinessError('STATE_CONFLICT');
      await this.repository.appendAuditEvent(
        {
          organizationId: actor.organizationId,
          bundleId: null,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'MST_WATCHLIST_ADDED',
          targetType: 'mst_watchlist',
          targetId: created.id,
          payload: { taxCode: created.taxCode, riskLevel: created.riskLevel },
          createdAt: this.clock.now(),
        },
        context,
      );
      return created;
    });
  }

  async deleteMstWatchlistEntry(actor: AccountIdentity, entryId: string): Promise<void> {
    this.assertAdmin(actor);
    await this.transactions.run(async context => {
      const removed = await this.repository.deleteMstWatchlistEntry(actor.organizationId, entryId, context);
      if (!removed) throw new BusinessError('NOT_FOUND');
      await this.repository.appendAuditEvent(
        {
          organizationId: actor.organizationId,
          bundleId: null,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'MST_WATCHLIST_REMOVED',
          targetType: 'mst_watchlist',
          targetId: entryId,
          payload: {},
          createdAt: this.clock.now(),
        },
        context,
      );
    });
  }

  async listTolerancePolicies(
    actor: AccountIdentity,
  ): Promise<{ policies: TolerancePolicyRecord[]; defaultPolicy: TolerancePolicyRecord }> {
    this.assertAdminOrAccountant(actor);
    const defaultPolicy = await this.repository.ensureDefaultTolerancePolicy(actor.organizationId);
    const policies = await this.repository.listTolerancePolicies(actor.organizationId);
    return { policies, defaultPolicy };
  }

  async upsertTolerancePolicy(
    actor: AccountIdentity,
    input: UpsertTolerancePolicyInput,
  ): Promise<TolerancePolicyRecord> {
    this.assertAdmin(actor);
    const now = this.clock.now();
    return this.transactions.run(async context => {
      const policy = await this.repository.upsertTolerancePolicy(
        {
          organizationId: actor.organizationId,
          name: input.name,
          priceTolerancePct: input.priceTolerancePct,
          qtyTolerancePct: input.qtyTolerancePct,
          amountToleranceVnd: input.amountToleranceVnd,
          autoApproveMaxVnd: input.autoApproveMaxVnd,
          isDefault: input.isDefault,
          updatedAt: now,
        },
        context,
      );
      await this.repository.appendAuditEvent(
        {
          organizationId: actor.organizationId,
          bundleId: null,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'TOLERANCE_POLICY_UPDATED',
          targetType: 'tolerance_policy',
          targetId: policy.id,
          payload: {
            priceTolerancePct: policy.priceTolerancePct,
            qtyTolerancePct: policy.qtyTolerancePct,
            amountToleranceVnd: policy.amountToleranceVnd,
          },
          createdAt: now,
        },
        context,
      );
      return policy;
    });
  }

  async listPurchaseOrders(actor: AccountIdentity): Promise<PurchaseOrderRecord[]> {
    this.assertAdminOrAccountant(actor);
    return this.repository.listPurchaseOrders(actor.organizationId);
  }

  async createPurchaseOrder(
    actor: AccountIdentity,
    input: CreatePurchaseOrderInput,
  ): Promise<PurchaseOrderRecord> {
    this.assertAdmin(actor);
    const vendor = await this.repository.findVendorById(input.vendorId);
    if (!vendor) throw new BusinessError('NOT_FOUND');
    this.assertOrgAccess(actor, vendor.organizationId);

    const computedLines = input.lineItems.map(line => {
      const lineTotalVnd = Math.round(line.quantity * line.unitPriceVnd);
      return {
        lineNo: line.lineNo,
        sku: line.sku,
        description: line.description,
        unit: line.unit,
        quantity: line.quantity,
        unitPriceVnd: line.unitPriceVnd,
        vatRate: line.vatRate,
        lineTotalVnd,
      };
    });
    const subtotalVnd = computedLines.reduce((sum, item) => sum + item.lineTotalVnd, 0);
    const vatVnd = computedLines.reduce(
      (sum, item) => sum + Math.round((item.lineTotalVnd * item.vatRate) / 100),
      0,
    );
    const totalVnd = subtotalVnd + vatVnd;

    return this.transactions.run(async context => {
      const created = await this.repository.createPurchaseOrder(
        {
          organizationId: actor.organizationId,
          vendorId: vendor.id,
          poNumber: input.poNumber,
          currency: input.currency,
          subtotalVnd,
          vatVnd,
          totalVnd,
          issuedAt: input.issuedAt ? new Date(input.issuedAt) : this.clock.now(),
          lineItems: computedLines,
        },
        context,
      );
      if (!created) throw new BusinessError('STATE_CONFLICT');
      await this.repository.appendAuditEvent(
        {
          organizationId: actor.organizationId,
          bundleId: null,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'PURCHASE_ORDER_CREATED',
          targetType: 'purchase_order',
          targetId: created.id,
          payload: { poNumber: created.poNumber, totalVnd: created.totalVnd },
          createdAt: this.clock.now(),
        },
        context,
      );
      return created;
    });
  }

  async listGrns(actor: AccountIdentity): Promise<GrnRecord[]> {
    this.assertAdminOrAccountant(actor);
    return this.repository.listGrns(actor.organizationId);
  }

  async createGrn(actor: AccountIdentity, input: CreateGrnInput): Promise<GrnRecord> {
    this.assertAdmin(actor);
    const po = await this.repository.findPurchaseOrderById(input.purchaseOrderId);
    if (!po) throw new BusinessError('NOT_FOUND');
    this.assertOrgAccess(actor, po.organizationId);

    return this.transactions.run(async context => {
      const created = await this.repository.createGrn(
        {
          organizationId: actor.organizationId,
          purchaseOrderId: po.id,
          vendorId: po.vendorId,
          grnNumber: input.grnNumber,
          warehouse: input.warehouse,
          receivedAt: input.receivedAt ? new Date(input.receivedAt) : this.clock.now(),
          lineItems: input.lineItems.map(line => ({
            poLineItemId: line.poLineItemId ?? null,
            lineNo: line.lineNo,
            description: line.description,
            receivedQty: line.receivedQty,
            unit: line.unit,
          })),
        },
        context,
      );
      if (!created) throw new BusinessError('STATE_CONFLICT');
      await this.repository.appendAuditEvent(
        {
          organizationId: actor.organizationId,
          bundleId: null,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'GRN_CREATED',
          targetType: 'grn',
          targetId: created.id,
          payload: { grnNumber: created.grnNumber, purchaseOrderId: po.id },
          createdAt: this.clock.now(),
        },
        context,
      );
      return created;
    });
  }

  // --- Bundles & Extraction ---

  private expandUploadedFiles(files: UploadedFileInput[]): Array<{
    filename: string;
    mimeType: string;
    content: Buffer;
    docType: ReturnType<typeof inferDocType>;
  }> {
    if (!files.length) throw new BusinessError('VALIDATION_FAILED');
    const expanded: Array<{
      filename: string;
      mimeType: string;
      content: Buffer;
      docType: ReturnType<typeof inferDocType>;
    }> = [];

    for (const file of files) {
      const lower = file.originalname.toLowerCase();
      if (lower.endsWith('.zip') || file.mimetype.includes('zip')) {
        const unzipped = this.zipExtractor.extract(file.buffer);
        for (const entry of unzipped) {
          expanded.push({
            filename: entry.filename,
            mimeType: entry.mimeType,
            content: entry.content,
            docType: inferDocType(entry.filename, entry.mimeType),
          });
        }
      } else {
        if (!isAllowedUploadFilename(file.originalname)) {
          throw new BusinessError('VALIDATION_FAILED');
        }
        const safeMimeType = inferMimeTypeFromExtension(file.originalname);
        expanded.push({
          filename: file.originalname,
          mimeType: safeMimeType,
          content: file.buffer,
          docType: inferDocType(file.originalname, safeMimeType),
        });
      }
    }

    if (expanded.length === 0) throw new BusinessError('VALIDATION_FAILED');
    return expanded;
  }

  private groupFilesForAutoBundle<
    T extends { filename: string; docType: ReturnType<typeof inferDocType> },
  >(files: T[], autoBundle: boolean): T[][] {
    if (!autoBundle || files.length <= 1) return [files];

    const invoiceFiles = files.filter(file =>
      ['invoice_xml', 'invoice_pdf', 'invoice_image'].includes(file.docType),
    );
    const supportingFiles = files.filter(
      file => !['invoice_xml', 'invoice_pdf', 'invoice_image'].includes(file.docType),
    );

    const groups = new Map<string, T[]>();
    for (const inv of invoiceFiles) {
      const stem = normalizeBundleStem(inv.filename) || 'DEFAULT';
      const list = groups.get(stem) ?? [];
      list.push(inv);
      groups.set(stem, list);
    }

    if (groups.size <= 1) return [files];

    const result = [...groups.values()];
    for (const sup of supportingFiles) {
      const supStem = normalizeBundleStem(sup.filename);
      const matchingGroup = [...groups.entries()].find(([stem]) => stem === supStem)?.[1];
      if (matchingGroup) {
        matchingGroup.push(sup);
      } else {
        result[0].push(sup);
      }
    }
    return result;
  }

  async createBundles(
    actor: AccountIdentity,
    command: CreateBundlesCommand,
  ): Promise<ReconciliationBundleDetail[]> {
    const expandedFiles = this.expandUploadedFiles(command.files);

    let parentBundle: BundleRecord | undefined;
    if (command.parentBundleId) {
      parentBundle = await this.repository.findBundleRawById(command.parentBundleId);
      if (!parentBundle) throw new BusinessError('NOT_FOUND');
      this.assertBundleReadAccess(actor, parentBundle);
    }

    // Server-enforced vendorId for vendor role (ignores client-supplied vendorId)
    let resolvedVendorId: string | undefined;
    if (actor.role === 'vendor') {
      if (!actor.vendorId) throw new BusinessError('FORBIDDEN');
      resolvedVendorId = actor.vendorId;
    } else {
      resolvedVendorId = command.vendorId ?? parentBundle?.vendorId;
    }

    let explicitPo: PurchaseOrderRecord | undefined;
    if (command.purchaseOrderId) {
      explicitPo = await this.repository.findPurchaseOrderById(command.purchaseOrderId);
      if (!explicitPo) throw new BusinessError('NOT_FOUND');
      this.assertOrgAccess(actor, explicitPo.organizationId);
      if (resolvedVendorId && explicitPo.vendorId !== resolvedVendorId) {
        throw new BusinessError('FORBIDDEN');
      }
      resolvedVendorId = resolvedVendorId ?? explicitPo.vendorId;
    }

    let explicitGrn: GrnRecord | undefined;
    if (command.grnId) {
      explicitGrn = await this.repository.findGrnById(command.grnId);
      if (!explicitGrn) throw new BusinessError('NOT_FOUND');
      this.assertOrgAccess(actor, explicitGrn.organizationId);
      if (resolvedVendorId && explicitGrn.vendorId !== resolvedVendorId) {
        throw new BusinessError('FORBIDDEN');
      }
      resolvedVendorId = resolvedVendorId ?? explicitGrn.vendorId;
    }

    const fileGroups = this.groupFilesForAutoBundle(
      expandedFiles,
      Boolean(command.autoBundle) && !parentBundle,
    );

    const createdDetails: ReconciliationBundleDetail[] = [];

    for (const group of fileGroups) {
      const bundleId = randomUUID();
      const extractedDocs: Array<{
        file: (typeof expandedFiles)[number];
        documentId: string;
        stored: Awaited<ReturnType<DocumentStoragePort['putObject']>>;
        extracted: ExtractDocumentOutput;
      }> = [];

      for (const file of group) {
        const documentId = randomUUID();
        const stored = await this.storage.putObject({
          organizationId: actor.organizationId,
          bundleId,
          filename: file.filename,
          mimeType: file.mimeType,
          content: file.content,
        });
        const extracted = await this.agentClient.extractDocument({
          filename: file.filename,
          mimeType: file.mimeType,
          docType: file.docType,
          content: file.content,
        });
        extractedDocs.push({ file, documentId, stored, extracted });
      }

      // Resolve vendor if admin/accountant omitted vendorId
      let vendorIdForGroup = resolvedVendorId;
      if (!vendorIdForGroup) {
        const detectedTaxCode = extractedDocs
          .map(d => d.extracted.xmlParsedFields?.sellerTaxCode ?? (d.extracted.ocrFields.sellerTaxCode as string | undefined))
          .find(Boolean);
        if (detectedTaxCode) {
          const matchedVendor = await this.repository.findVendorByTaxCode(actor.organizationId, detectedTaxCode);
          if (matchedVendor) vendorIdForGroup = matchedVendor.id;
        }
      }
      if (!vendorIdForGroup) {
        const orgVendors = await this.repository.listVendors(actor.organizationId);
        if (orgVendors.length === 1) vendorIdForGroup = orgVendors[0].id;
      }
      if (!vendorIdForGroup) throw new BusinessError('VALIDATION_FAILED');

      const vendor = await this.repository.findVendorById(vendorIdForGroup);
      if (!vendor) throw new BusinessError('NOT_FOUND');
      this.assertOrgAccess(actor, vendor.organizationId);

      // Auto-resolve PO / GRN if not explicitly provided
      let poForGroup = explicitPo;
      if (!poForGroup && parentBundle?.purchaseOrderId) {
        poForGroup = await this.repository.findPurchaseOrderById(parentBundle.purchaseOrderId);
      }
      if (!poForGroup) {
        const poNumberCandidate = extractedDocs
          .map(d => (d.extracted.ocrFields.poNumber as string | undefined) ?? undefined)
          .find(Boolean);
        if (poNumberCandidate) {
          const byNum = await this.repository.findPurchaseOrderByNumber(actor.organizationId, poNumberCandidate);
          if (byNum && byNum.vendorId === vendor.id) poForGroup = byNum;
        }
      }
      let grnForGroup = explicitGrn;
      if (!grnForGroup && parentBundle?.grnId) {
        grnForGroup = await this.repository.findGrnById(parentBundle.grnId);
      }
      if (!grnForGroup && poForGroup) {
        grnForGroup = await this.repository.findGrnByPoId(actor.organizationId, poForGroup.id);
      }

      const [tolerancePolicy, bankAccounts, watchlist] = await Promise.all([
        this.repository.ensureDefaultTolerancePolicy(actor.organizationId),
        this.repository.listVendorBankAccounts(actor.organizationId, vendor.id),
        this.repository.listMstWatchlist(actor.organizationId),
      ]);

      const excludeLineage: string[] = [];
      let cursor = parentBundle;
      while (cursor) {
        excludeLineage.push(cursor.id);
        cursor = cursor.parentBundleId
          ? await this.repository.findBundleRawById(cursor.parentBundleId)
          : undefined;
      }

      const { existingInvoiceKeys, existingDocHashes } =
        await this.repository.findExistingDuplicateInputs(actor.organizationId, excludeLineage);

      const evalResult = await this.agentClient.evaluateBundle({
        bundleId,
        organizationId: actor.organizationId,
        documents: extractedDocs.map(doc => ({
          documentId: doc.documentId,
          filename: doc.file.filename,
          docType: doc.file.docType,
          xmlParsedFields: doc.extracted.xmlParsedFields,
          ocrFields: doc.extracted.ocrFields,
          editedFields: {},
          lineItems: doc.extracted.lineItems,
          sha256: doc.stored.sha256,
          boundingBoxes: doc.extracted.boundingBoxes,
        })),
        purchaseOrder: poForGroup
          ? {
              id: poForGroup.id,
              poNumber: poForGroup.poNumber,
              vendorTaxCode: vendor.taxCode,
              currency: poForGroup.currency,
              subtotalVnd: poForGroup.subtotalVnd,
              vatVnd: poForGroup.vatVnd,
              totalVnd: poForGroup.totalVnd,
              lineItems: poForGroup.lineItems,
            }
          : null,
        grn: grnForGroup
          ? {
              id: grnForGroup.id,
              grnNumber: grnForGroup.grnNumber,
              warehouse: grnForGroup.warehouse,
              lineItems: grnForGroup.lineItems,
            }
          : null,
        tolerancePolicy: {
          name: tolerancePolicy.name,
          priceTolerancePct: tolerancePolicy.priceTolerancePct,
          qtyTolerancePct: tolerancePolicy.qtyTolerancePct,
          amountToleranceVnd: tolerancePolicy.amountToleranceVnd,
          autoApproveMaxVnd: tolerancePolicy.autoApproveMaxVnd,
        },
        verifiedBankAccounts: bankAccounts.map(account => ({
          bankName: account.bankName,
          accountNumber: account.accountNumber,
          accountHolder: account.accountHolder,
          isVerified: account.isVerified,
          isPrimary: account.isPrimary,
        })),
        mstWatchlist: watchlist.map(entry => ({
          taxCode: entry.taxCode,
          companyName: entry.companyName,
          riskLevel: entry.riskLevel,
          reason: entry.reason,
        })),
        existingInvoiceKeys,
        existingDocHashes,
      });

      const primaryDoc =
        extractedDocs.find(d => d.file.docType === 'invoice_xml') ??
        extractedDocs.find(d => d.file.docType === 'invoice_pdf') ??
        extractedDocs.find(d => d.file.docType === 'invoice_image') ??
        extractedDocs[0];

      const primaryXml = primaryDoc.extracted.xmlParsedFields;
      const primaryOcr = primaryDoc.extracted.ocrFields;
      const invoiceNumber =
        primaryXml?.invoiceNumber ??
        (typeof primaryOcr.invoiceNumber === 'string' ? primaryOcr.invoiceNumber : null);
      const invoiceSeries =
        primaryXml?.invoiceSeries ??
        (typeof primaryOcr.invoiceSeries === 'string' ? primaryOcr.invoiceSeries : null);
      const vendorTaxCode =
        primaryXml?.sellerTaxCode ??
        (typeof primaryOcr.sellerTaxCode === 'string' ? primaryOcr.sellerTaxCode : vendor.taxCode);

      const primaryLineItems =
        primaryXml?.lineItems?.length
          ? primaryXml.lineItems.map(item => ({ ...item, confidence: 1 }))
          : primaryDoc.extracted.lineItems;

      const scalarSnapshot: Record<string, unknown> = {
        invoiceNumber,
        invoiceSeries,
        issueDate: primaryXml?.issueDate ?? primaryOcr.issueDate ?? null,
        vendorTaxCode,
        sellerBankAccount: primaryXml?.sellerBankAccount ?? primaryOcr.sellerBankAccount ?? null,
        subtotalVnd: primaryXml?.subtotalVnd ?? primaryOcr.subtotalVnd ?? null,
        vatAmountVnd: primaryXml?.vatAmountVnd ?? primaryOcr.vatAmountVnd ?? null,
        totalVnd: primaryXml?.totalVnd ?? primaryOcr.totalVnd ?? null,
      };
      const ocrTotalFieldsCount = computeOcrTotalFieldsCount(scalarSnapshot, primaryLineItems.length);
      const semByLineNo = new Map(evalResult.semanticMatches.map(match => [match.invoiceLineNo, match]));

      const version = parentBundle ? parentBundle.version + 1 : 1;
      const bundleCode = parentBundle
        ? parentBundle.bundleCode
        : `BN-${this.clock.now().getUTCFullYear()}-${bundleId.slice(0, 6).toUpperCase()}`;

      await this.transactions.run(async context => {
        await this.repository.createBundleAggregate(
          {
            bundle: {
              id: bundleId,
              organizationId: actor.organizationId,
              vendorId: vendor.id,
              purchaseOrderId: poForGroup?.id ?? null,
              grnId: grnForGroup?.id ?? null,
              bundleCode,
              version,
              parentBundleId: parentBundle?.id ?? null,
              invoiceNumber,
              invoiceSeries,
              vendorTaxCode,
              status: evalResult.recommendedStatus,
              riskLevel: evalResult.riskLevel,
              fieldCorrectionRate: 0,
              ocrEditedFieldsCount: 0,
              ocrTotalFieldsCount,
              editedFieldKeys: [],
              submittedBy: actor.id,
            },
            documents: extractedDocs.map(doc => ({
              id: doc.documentId,
              organizationId: actor.organizationId,
              bundleId,
              docType: doc.file.docType,
              filename: doc.file.filename,
              mimeType: doc.file.mimeType,
              byteSize: doc.stored.byteSize,
              sha256: doc.stored.sha256,
              storageKey: doc.stored.storageKey,
              storageBackend: doc.stored.storageBackend,
              extractionStatus: 'extracted',
              extractionProvider: doc.extracted.extractionProvider,
              ocrPayload: {
                rawText: doc.extracted.rawText,
                ocrFields: doc.extracted.ocrFields,
                overallConfidence: doc.extracted.overallConfidence,
                warnings: doc.extracted.warnings,
              },
              boundingBoxes: doc.extracted.boundingBoxes,
              xmlParsedFields: doc.extracted.xmlParsedFields,
              editedFields: null,
            })),
            lineItems: primaryLineItems.map(item => {
              const sem = semByLineNo.get(item.lineNo);
              return {
                bundleId,
                organizationId: actor.organizationId,
                lineNo: item.lineNo,
                description: item.description,
                unit: item.unit,
                quantity: item.quantity,
                unitPriceVnd: item.unitPriceVnd,
                vatRate: item.vatRate,
                vatAmountVnd: item.vatAmountVnd,
                lineTotalVnd: item.lineTotalVnd,
                confidence: item.confidence,
                matchedPoLineId: sem?.poLineId ?? null,
                matchedGrnLineId: sem?.grnLineId ?? null,
                semanticScore: sem?.similarityScore ?? null,
                matchExplanation: sem?.explanationVi ?? null,
              };
            }),
            matchResult: {
              bundleId,
              organizationId: actor.organizationId,
              overallStatus: evalResult.overallStatus,
              threeWaySummary: evalResult.threeWaySummary,
              discrepancies: evalResult.discrepancies,
              fraudFindings: evalResult.fraudFindings,
              semanticMatches: evalResult.semanticMatches,
              aiTriageSummary: evalResult.aiTriageSummary,
              aiDraftClarification: evalResult.aiDraftClarification,
              pipelineTrace: evalResult.pipelineTrace,
            },
          },
          context,
        );

        await this.repository.appendAuditEvent(
          {
            organizationId: actor.organizationId,
            bundleId,
            actorId: actor.id,
            actorRole: actor.role,
            action: parentBundle ? 'BUNDLE_RESUBMITTED' : 'BUNDLE_SUBMITTED',
            targetType: 'reconciliation_bundle',
            targetId: bundleId,
            payload: {
              bundleCode,
              version,
              parentBundleId: parentBundle?.id ?? null,
              status: evalResult.recommendedStatus,
              overallStatus: evalResult.overallStatus,
              documentCount: extractedDocs.length,
            },
            createdAt: this.clock.now(),
          },
          context,
        );
      });

      this.events.emit(bundleId, {
        type: 'match_completed',
        bundleId,
        status: evalResult.recommendedStatus,
        overallStatus: evalResult.overallStatus,
        riskLevel: evalResult.riskLevel,
      });
      this.events.emit(bundleId, {
        type: 'done',
        bundleId,
        status: evalResult.recommendedStatus,
      });

      const detail = await this.repository.getBundleDetail(bundleId);
      if (detail) createdDetails.push(projectBundleDetail(detail));
    }

    return createdDetails;
  }

  async listBundles(
    actor: AccountIdentity,
    filters?: { status?: BundleStatus; vendorId?: string },
  ): Promise<ReconciliationBundleSummary[]> {
    const scopedVendorId = actor.role === 'vendor' ? (actor.vendorId ?? '__none__') : filters?.vendorId;
    if (actor.role === 'vendor' && !actor.vendorId) throw new BusinessError('FORBIDDEN');
    const rows = await this.repository.listBundles(actor.organizationId, {
      vendorId: scopedVendorId,
      status: filters?.status,
    });
    const evidence = await this.repository.listWorkEvidence(actor.organizationId, rows.map(row => row.id));
    const group = <T extends { bundleId: string }>(items: T[]) => {
      const result = new Map<string, T[]>();
      for (const item of items) {
        const existing = result.get(item.bundleId);
        if (existing) existing.push(item);
        else result.set(item.bundleId, [item]);
      }
      return result;
    };
    const documents = group(evidence.documents), matches = group(evidence.matches), threads = group(evidence.threads);
    return rows.map(row => ({ ...projectBundleSummary(row), invoiceTotalVnd: matches.get(row.id)?.[0]?.threeWaySummary.invoiceTotalVnd ?? null, currency: null, ...classifyWork(actor.role, row,
      documents.get(row.id) ?? [], matches.get(row.id)?.[0], threads.get(row.id) ?? []) }));
  }

  async getBundleDetail(actor: AccountIdentity, bundleId: string): Promise<ReconciliationBundleDetail> {
    const detail = await this.repository.getBundleDetail(bundleId);
    if (!detail) throw new BusinessError('NOT_FOUND');
    this.assertBundleReadAccess(actor, detail.bundle);
    return projectBundleDetail(detail);
  }

  async getDocumentContent(
    actor: AccountIdentity,
    documentId: string,
  ): Promise<{ filename: string; mimeType: string; content: Buffer }> {
    const found = await this.repository.findDocumentById(documentId);
    if (!found) throw new BusinessError('NOT_FOUND');
    this.assertBundleReadAccess(actor, found.bundle);
    const content = await this.storage.getObject(found.document.storageKey, found.document.storageBackend);
    return {
      filename: found.document.filename,
      mimeType: found.document.mimeType,
      content,
    };
  }

  // --- OCR Inline Edit ---

  async editOcrFields(
    actor: AccountIdentity,
    bundleId: string,
    input: OcrFieldEditInput,
  ): Promise<ReconciliationBundleDetail> {
    this.assertAdminOrAccountant(actor);
    const detail = await this.repository.getBundleDetail(bundleId);
    if (!detail) throw new BusinessError('NOT_FOUND');
    this.assertOrgAccess(actor, detail.bundle.organizationId);

    if (['approved', 'rejected', 'overridden'].includes(detail.bundle.status)) {
      throw new BusinessError('STATE_CONFLICT');
    }

    const targetDoc: DocumentRecord | undefined = input.documentId
      ? detail.documents.find(doc => doc.id === input.documentId)
      : (detail.documents.find(doc => doc.docType === 'invoice_image') ??
          detail.documents.find(doc => doc.docType === 'invoice_pdf') ??
          detail.documents.find(doc => doc.docType === 'invoice_xml') ??
          detail.documents[0]);
    if (!targetDoc) throw new BusinessError('NOT_FOUND');

    const editedKeys = new Set(detail.bundle.editedFieldKeys);
    const nextDocEditedFields: Record<string, unknown> = {
      ...(targetDoc.editedFields ?? {}),
      _reviewed: true,
    };

    for (const key of SCALAR_OCR_EDITABLE_KEYS) {
      const value = input[key];
      if (value !== undefined) {
        editedKeys.add(key);
        nextDocEditedFields[key] = value;
        if (key === 'vendorTaxCode') {
          nextDocEditedFields.sellerTaxCode = value;
        }
      }
    }

    const nextLineItems: InvoiceLineItemRecord[] = detail.lineItems.map(line => ({ ...line }));
    if (input.lineItems && input.lineItems.length > 0) {
      for (const edit of input.lineItems) {
        const existing = nextLineItems.find(item => item.lineNo === edit.lineNo);
        if (!existing) continue;
        for (const field of LINE_ITEM_OCR_EDITABLE_KEYS) {
          const val = edit[field];
          if (val !== undefined) {
            editedKeys.add(`lineItems.${edit.lineNo}.${field}`);
            (existing as unknown as Record<string, unknown>)[field] = val;
          }
        }
        if (edit.lineTotalVnd === undefined && (edit.quantity !== undefined || edit.unitPriceVnd !== undefined)) {
          existing.lineTotalVnd = Math.round(existing.quantity * existing.unitPriceVnd);
        }
        existing.vatAmountVnd = Math.round((existing.lineTotalVnd * existing.vatRate) / 100);
        existing.confidence = 1;
      }
      nextDocEditedFields.lineItems = nextLineItems.map(item => ({
        lineNo: item.lineNo,
        description: item.description,
        unit: item.unit,
        quantity: item.quantity,
        unitPriceVnd: item.unitPriceVnd,
        vatRate: item.vatRate,
        vatAmountVnd: item.vatAmountVnd,
        lineTotalVnd: item.lineTotalVnd,
        confidence: 1,
      }));
    }

    const [tolerancePolicy, bankAccounts, watchlist] = await Promise.all([
      this.repository.ensureDefaultTolerancePolicy(actor.organizationId),
      this.repository.listVendorBankAccounts(actor.organizationId, detail.bundle.vendorId),
      this.repository.listMstWatchlist(actor.organizationId),
    ]);

    const excludeIds = [detail.bundle.id];
    if (detail.bundle.parentBundleId) excludeIds.push(detail.bundle.parentBundleId);
    const { existingInvoiceKeys, existingDocHashes } =
      await this.repository.findExistingDuplicateInputs(actor.organizationId, excludeIds);

    const evalResult = await this.agentClient.evaluateBundle({
      bundleId: detail.bundle.id,
      organizationId: actor.organizationId,
      documents: detail.documents.map(doc => {
        const isTarget = doc.id === targetDoc.id;
        const ocrFields =
          doc.ocrPayload && typeof doc.ocrPayload.ocrFields === 'object' && doc.ocrPayload.ocrFields
            ? (doc.ocrPayload.ocrFields as Record<string, unknown>)
            : {};
        return {
          documentId: doc.id,
          filename: doc.filename,
          docType: doc.docType,
          xmlParsedFields: doc.xmlParsedFields,
          ocrFields,
          editedFields: isTarget ? nextDocEditedFields : (doc.editedFields ?? {}),
          lineItems: (isTarget ? nextLineItems : detail.lineItems).map(item => ({
            lineNo: item.lineNo,
            description: item.description,
            unit: item.unit,
            quantity: item.quantity,
            unitPriceVnd: item.unitPriceVnd,
            vatRate: item.vatRate,
            vatAmountVnd: item.vatAmountVnd,
            lineTotalVnd: item.lineTotalVnd,
            confidence: item.confidence,
          })),
          sha256: doc.sha256,
          boundingBoxes: doc.boundingBoxes,
        };
      }),
      purchaseOrder: detail.purchaseOrder
        ? {
            id: detail.purchaseOrder.id,
            poNumber: detail.purchaseOrder.poNumber,
            vendorTaxCode: detail.vendor?.taxCode ?? detail.bundle.vendorTaxCode ?? '',
            currency: detail.purchaseOrder.currency,
            subtotalVnd: detail.purchaseOrder.subtotalVnd,
            vatVnd: detail.purchaseOrder.vatVnd,
            totalVnd: detail.purchaseOrder.totalVnd,
            lineItems: detail.purchaseOrder.lineItems,
          }
        : null,
      grn: detail.grn
        ? {
            id: detail.grn.id,
            grnNumber: detail.grn.grnNumber,
            warehouse: detail.grn.warehouse,
            lineItems: detail.grn.lineItems,
          }
        : null,
      tolerancePolicy: {
        name: tolerancePolicy.name,
        priceTolerancePct: tolerancePolicy.priceTolerancePct,
        qtyTolerancePct: tolerancePolicy.qtyTolerancePct,
        amountToleranceVnd: tolerancePolicy.amountToleranceVnd,
        autoApproveMaxVnd: tolerancePolicy.autoApproveMaxVnd,
      },
      verifiedBankAccounts: bankAccounts.map(account => ({
        bankName: account.bankName,
        accountNumber: account.accountNumber,
        accountHolder: account.accountHolder,
        isVerified: account.isVerified,
        isPrimary: account.isPrimary,
      })),
      mstWatchlist: watchlist.map(entry => ({
        taxCode: entry.taxCode,
        companyName: entry.companyName,
        riskLevel: entry.riskLevel,
        reason: entry.reason,
      })),
      existingInvoiceKeys,
      existingDocHashes,
    });

    const editedFieldKeys = [...editedKeys];
    const ocrEditedFieldsCount = editedFieldKeys.length;
    const totalFieldsCount = Math.max(detail.bundle.ocrTotalFieldsCount, ocrEditedFieldsCount, 1);
    const fieldCorrectionRate = computeFieldCorrectionRate(ocrEditedFieldsCount, totalFieldsCount);
    const semByLineNo = new Map(evalResult.semanticMatches.map(match => [match.invoiceLineNo, match]));
    const now = this.clock.now();

    await this.transactions.run(async context => {
      // OCR can finish after another request has already decided this bundle.
      const current = await this.repository.findBundleRawById(detail.bundle.id, context);
      if (!current || current.status !== detail.bundle.status || current.proposedBy !== detail.bundle.proposedBy
        || current.updatedAt.getTime() !== detail.bundle.updatedAt.getTime()) {
        throw new BusinessError('STATE_CONFLICT');
      }
      await this.repository.updateBundleAfterOcrEdit(
        {
          bundleId: detail.bundle.id,
          documentId: targetDoc.id,
          editedFields: nextDocEditedFields,
          status: evalResult.recommendedStatus,
          riskLevel: evalResult.riskLevel,
          invoiceNumber: input.invoiceNumber ?? detail.bundle.invoiceNumber,
          invoiceSeries: input.invoiceSeries ?? detail.bundle.invoiceSeries,
          vendorTaxCode: input.vendorTaxCode ?? detail.bundle.vendorTaxCode,
          editedFieldKeys,
          ocrEditedFieldsCount,
          ocrTotalFieldsCount: totalFieldsCount,
          fieldCorrectionRate,
          lineItems: nextLineItems.map(item => {
            const sem = semByLineNo.get(item.lineNo);
            return {
              lineNo: item.lineNo,
              description: item.description,
              unit: item.unit,
              quantity: item.quantity,
              unitPriceVnd: item.unitPriceVnd,
              vatRate: item.vatRate,
              vatAmountVnd: item.vatAmountVnd,
              lineTotalVnd: item.lineTotalVnd,
              confidence: item.confidence,
              matchedPoLineId: sem?.poLineId ?? item.matchedPoLineId,
              matchedGrnLineId: sem?.grnLineId ?? item.matchedGrnLineId,
              semanticScore: sem?.similarityScore ?? item.semanticScore,
              matchExplanation: sem?.explanationVi ?? item.matchExplanation,
            };
          }),
          matchResult: {
            overallStatus: evalResult.overallStatus,
            threeWaySummary: evalResult.threeWaySummary,
            discrepancies: evalResult.discrepancies,
            fraudFindings: evalResult.fraudFindings,
            semanticMatches: evalResult.semanticMatches,
            aiTriageSummary: evalResult.aiTriageSummary,
            aiDraftClarification: evalResult.aiDraftClarification,
            pipelineTrace: evalResult.pipelineTrace,
          },
          updatedAt: now,
        },
        context,
      );

      await this.repository.appendAuditEvent(
        {
          organizationId: actor.organizationId,
          bundleId: detail.bundle.id,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'OCR_FIELDS_EDITED',
          targetType: 'reconciliation_bundle',
          targetId: detail.bundle.id,
          payload: {
            editedFieldKeys,
            ocrEditedFieldsCount,
            fieldCorrectionRate,
            nextStatus: evalResult.recommendedStatus,
          },
          createdAt: now,
        },
        context,
      );
    });

    const updated = await this.repository.getBundleDetail(bundleId);
    if (!updated) throw new BusinessError('NOT_FOUND');
    return projectBundleDetail(updated);
  }

  // --- Clarifications ---

  async createClarificationThread(
    actor: AccountIdentity,
    bundleId: string,
    input: CreateClarificationThreadInput,
  ) {
    this.assertAdminOrAccountant(actor);
    const detail = await this.repository.getBundleDetail(bundleId);
    if (!detail) throw new BusinessError('NOT_FOUND');
    this.assertOrgAccess(actor, detail.bundle.organizationId);

    if (input.invoiceLineItemId) {
      const ownsLine = detail.lineItems.some(item => item.id === input.invoiceLineItemId);
      if (!ownsLine) throw new BusinessError('VALIDATION_FAILED');
    }

    const now = this.clock.now();
    return this.transactions.run(async context => {
      const thread = await this.repository.createClarificationThread(
        {
          bundleId,
          organizationId: actor.organizationId,
          invoiceLineItemId: input.invoiceLineItemId ?? null,
          subject: input.subject,
          createdBy: actor.id,
          authorRole: actor.role,
          body: input.body,
          isAiDraft: input.isAiDraft,
          now,
        },
        context,
      );

      await this.repository.appendAuditEvent(
        {
          organizationId: actor.organizationId,
          bundleId,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'CLARIFICATION_CREATED',
          targetType: 'clarification_thread',
          targetId: thread.id,
          payload: { subject: thread.subject, invoiceLineItemId: thread.invoiceLineItemId },
          createdAt: now,
        },
        context,
      );

      return {
        ...thread,
        createdAt: thread.createdAt.toISOString(),
        updatedAt: thread.updatedAt.toISOString(),
        messages: thread.messages.map(msg => ({ ...msg, createdAt: msg.createdAt.toISOString() })),
      };
    });
  }

  async postClarificationMessage(
    actor: AccountIdentity,
    threadId: string,
    input: CreateClarificationMessageInput,
  ) {
    const found = await this.repository.findClarificationThreadById(threadId);
    if (!found) throw new BusinessError('NOT_FOUND');
    this.assertBundleReadAccess(actor, found.bundle);

    const nextThreadStatus =
      actor.role === 'vendor'
        ? 'vendor_replied'
        : input.resolve
          ? 'resolved'
          : 'open';
    const now = this.clock.now();

    return this.transactions.run(async context => {
      const result = await this.repository.addClarificationMessage(
        {
          threadId,
          organizationId: actor.organizationId,
          authorId: actor.id,
          authorRole: actor.role,
          body: input.body,
          nextThreadStatus,
          now,
        },
        context,
      );

      await this.repository.appendAuditEvent(
        {
          organizationId: actor.organizationId,
          bundleId: found.bundle.id,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'CLARIFICATION_MESSAGE_POSTED',
          targetType: 'clarification_thread',
          targetId: threadId,
          payload: { messageId: result.message.id, status: nextThreadStatus },
          createdAt: now,
        },
        context,
      );

      return {
        message: { ...result.message, createdAt: result.message.createdAt.toISOString() },
        thread: {
          ...result.thread,
          createdAt: result.thread.createdAt.toISOString(),
          updatedAt: result.thread.updatedAt.toISOString(),
          messages: result.thread.messages.map(msg => ({
            ...msg,
            createdAt: msg.createdAt.toISOString(),
          })),
        },
      };
    });
  }

  // --- Maker-Checker ---

  async proposeApproval(
    actor: AccountIdentity,
    bundleId: string,
    note?: string,
  ): Promise<ReconciliationBundleDetail> {
    this.assertAdminOrAccountant(actor);
    await this.transactions.run(async context => {
      const bundle = await this.repository.findBundleRawById(bundleId, context);
      if (!bundle) throw new BusinessError('NOT_FOUND');
      this.assertOrgAccess(actor, bundle.organizationId);
      const evidence = await this.repository.getBundleDetail(bundleId, context);
      if (!evidence) throw new BusinessError('NOT_FOUND');

      if (['approved', 'rejected', 'overridden', 'fraud_flagged'].includes(bundle.status)) {
        throw new BusinessError('STATE_CONFLICT');
      }

      if (bundle.proposedBy || bundle.updatedAt.getTime() !== evidence.bundle.updatedAt.getTime() ||
        getApprovalBlockers(projectBundleDetail(evidence)).length) throw new BusinessError('STATE_CONFLICT');
      const now = this.clock.now();
      await this.repository.proposeBundleApproval(bundleId, actor.id, now, context);
      await this.repository.appendAuditEvent(
        {
          organizationId: actor.organizationId,
          bundleId,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'APPROVAL_PROPOSED',
          targetType: 'reconciliation_bundle',
          targetId: bundleId,
          payload: { note: note ?? '' },
          createdAt: now,
        },
        context,
      );
    });

    const updated = await this.repository.getBundleDetail(bundleId);
    if (!updated) throw new BusinessError('NOT_FOUND');
    return projectBundleDetail(updated);
  }

  async decideBundle(
    actor: AccountIdentity,
    bundleId: string,
    input: CheckerDecisionInput,
  ): Promise<ReconciliationBundleDetail> {
    this.assertAdmin(actor);
    await this.transactions.run(async context => {
      const bundle = await this.repository.findBundleRawById(bundleId, context);
      if (!bundle) throw new BusinessError('NOT_FOUND');
      this.assertOrgAccess(actor, bundle.organizationId);
      const evidence = await this.repository.getBundleDetail(bundleId, context);
      if (!evidence) throw new BusinessError('NOT_FOUND');

      if (['approved', 'rejected', 'overridden'].includes(bundle.status)) {
        throw new BusinessError('STATE_CONFLICT');
      }
      if (input.decision === 'approve' && bundle.status === 'fraud_flagged') {
        throw new BusinessError('STATE_CONFLICT');
      }

      if (input.expectedUpdatedAt && bundle.updatedAt.toISOString() !== input.expectedUpdatedAt) throw new BusinessError('STATE_CONFLICT');
      if (bundle.updatedAt.getTime() !== evidence.bundle.updatedAt.getTime()) throw new BusinessError('STATE_CONFLICT');
      if (input.decision !== 'reject' && getApprovalBlockers(projectBundleDetail(evidence)).length) {
        throw new BusinessError('STATE_CONFLICT');
      }

      const nextStatus: 'approved' | 'rejected' | 'overridden' =
        input.decision === 'approve'
          ? 'approved'
          : input.decision === 'reject'
            ? 'rejected'
            : 'overridden';
      const now = this.clock.now();
      await this.repository.decideBundle(
        {
          bundleId,
          status: nextStatus,
          decidedBy: actor.id,
          decisionReason: input.reason || null,
          decidedAt: now,
        },
        context,
      );
      await this.repository.appendAuditEvent(
        {
          organizationId: actor.organizationId,
          bundleId,
          actorId: actor.id,
          actorRole: actor.role,
          action: 'CHECKER_DECISION',
          targetType: 'reconciliation_bundle',
          targetId: bundleId,
          payload: {
            decision: input.decision,
            nextStatus,
            reason: input.reason || '',
            proposedBy: bundle.proposedBy,
            approvalMethod: input.decision === 'reject' ? null : getApprovalMethod(bundle, actor.id),
            selfApprovedByAdmin: input.decision !== 'reject' && bundle.proposedBy === actor.id,
            decidedByUploader: bundle.submittedBy === actor.id,
          },
          createdAt: now,
        },
        context,
      );
    });

    const updated = await this.repository.getBundleDetail(bundleId);
    if (!updated) throw new BusinessError('NOT_FOUND');
    return projectBundleDetail(updated);
  }

  // --- Audit Trail, Verification, Export & Metrics ---

  async listAuditEvents(actor: AccountIdentity): Promise<AuditEventRecord[]> {
    this.assertAdminOrAccountant(actor);
    return this.repository.listAuditEvents(actor.organizationId, 'desc');
  }

  async verifyAuditChain(actor: AccountIdentity): Promise<ChainVerifyResult> {
    this.assertAdmin(actor);
    const events = await this.repository.listAuditEvents(actor.organizationId, 'asc');
    return verifyAuditEventChain(events);
  }

  async exportAuditEvents(
    actor: AccountIdentity,
    format: 'csv' | 'json',
  ): Promise<{ contentType: string; filename: string; content: string }> {
    this.assertAdmin(actor);
    const events = await this.repository.listAuditEvents(actor.organizationId, 'asc');
    const stamp = this.clock.now().toISOString().slice(0, 10);

    if (format === 'json') {
      return {
        contentType: 'application/json; charset=utf-8',
        filename: `pyneath-audit-${stamp}.json`,
        content: JSON.stringify(
          {
            organizationId: actor.organizationId,
            exportedAt: this.clock.now().toISOString(),
            events: events.map(event => ({
              ...event,
              createdAt: event.createdAt.toISOString(),
            })),
          },
          null,
          2,
        ),
      };
    }

    const header = [
      'seq',
      'createdAt',
      'actorRole',
      'actorId',
      'action',
      'targetType',
      'targetId',
      'bundleId',
      'prevHash',
      'eventHash',
      'payload',
    ].join(',');
    const rows = events.map(event =>
      [
        csvCell(event.seq),
        csvCell(event.createdAt.toISOString()),
        csvCell(event.actorRole),
        csvCell(event.actorId),
        csvCell(event.action),
        csvCell(event.targetType),
        csvCell(event.targetId),
        csvCell(event.bundleId),
        csvCell(event.prevHash),
        csvCell(event.eventHash),
        csvCell(JSON.stringify(event.payload)),
      ].join(','),
    );
    return {
      contentType: 'text/csv; charset=utf-8',
      filename: `pyneath-audit-${stamp}.csv`,
      content: `\uFEFF${[header, ...rows].join('\n')}`,
    };
  }

  async getMetrics(actor: AccountIdentity): Promise<PipelineMetrics> {
    this.assertAdminOrAccountant(actor);
    return this.repository.getPipelineMetrics(actor.organizationId);
  }
}
