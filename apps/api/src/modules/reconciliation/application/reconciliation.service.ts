import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
import { revokeDecisionSchema, type RevokeDecision, contextualCommandSchema, findingKey, riskFingerprint, type ContextualCommand } from '@pyneath/contracts';
import { projectBundleSummary, projectBundleDetail } from './reconciliation.projection';
import { SmartReviewService, projectSmartDetail } from './smart-review.service';
import { classifyWork } from './work-classification';
import { getApprovalMethod } from '@pyneath/contracts';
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
  computeOcrTotalFieldsCount,
  inferDocType,
  normalizeBundleStem,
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
  preparedSources?: Array<{ filename:string;mimeType:string;content:Buffer;docType:import('@pyneath/contracts').DocType;stored:import('./reconciliation.ports').StoredObject;extracted:ExtractDocumentOutput;sourceDocumentId?:string }>;
  submission?: {bundleId:string;expectedParentUpdatedAt?:string;reason?:string;retainedDocumentIds?:string[];draftId?:string;groupId?:string;operationId?:string;commit:(context:TransactionContext,bundleId:string)=>Promise<void>};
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
          ocrRequiredThreshold: input.ocrRequiredThreshold,
          exceptionCodes: input.exceptionCodes,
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
            ocrRequiredThreshold: policy.ocrRequiredThreshold ?? 85,
            exceptionCodes: policy.exceptionCodes ?? [],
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
        throw new BusinessError('VALIDATION_FAILED');
      }
    }
    return result;
  }

  async createBundles(
    actor: AccountIdentity,
    command: CreateBundlesCommand,
  ): Promise<ReconciliationBundleDetail[]> {
    const expandedFiles: Array<{filename:string;mimeType:string;content:Buffer;docType:ReturnType<typeof inferDocType>;stored?:import('./reconciliation.ports').StoredObject;extracted?:ExtractDocumentOutput;sourceDocumentId?:string}> = command.preparedSources ?? this.expandUploadedFiles(command.files);

    let parentBundle: BundleRecord | undefined;
    if (command.parentBundleId) {
      parentBundle = await this.repository.findBundleRawById(command.parentBundleId);
      if (!parentBundle) throw new BusinessError('NOT_FOUND');
      this.assertBundleReadAccess(actor, parentBundle);
      if(['approved','rejected','overridden'].includes(parentBundle.status))throw new BusinessError('STATE_CONFLICT');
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
      const bundleId = command.submission?.bundleId ?? randomUUID();
      const extractedDocs: Array<{
        file: (typeof expandedFiles)[number];
        documentId: string;
        stored: Awaited<ReturnType<DocumentStoragePort['putObject']>>;
        extracted: ExtractDocumentOutput;
      }> = [];

      for (const file of group) {
        const documentId = randomUUID();
        const stored = file.stored ?? await this.storage.putObject({
          organizationId: actor.organizationId,
          bundleId,
          filename: file.filename,
          mimeType: file.mimeType,
          content: file.content,
        });
        const extracted = file.extracted ?? await this.agentClient.extractDocument({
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
          ocrRequiredThreshold: tolerancePolicy.ocrRequiredThreshold ?? 85,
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
        if(parentBundle){const locked=await this.repository.findBundleRawById(parentBundle.id,context);
          if(!locked || locked.reviewLedger?.supersededBy || locked.reviewLedger?.revocation || ['approved','rejected','overridden'].includes(locked.status) || (command.submission?.expectedParentUpdatedAt && locked.updatedAt.toISOString()!==command.submission.expectedParentUpdatedAt))throw new BusinessError('STATE_CONFLICT');}
        if(command.submission){
          const currentVendor=await this.repository.findVendorById(vendor.id,context);
          const currentPo=poForGroup?await this.repository.findPurchaseOrderById(poForGroup.id,context):undefined;
          const currentGrn=grnForGroup?await this.repository.findGrnById(grnForGroup.id,context):undefined;
          if(JSON.stringify(currentVendor)!==JSON.stringify(vendor)||JSON.stringify(currentPo)!==JSON.stringify(poForGroup)||JSON.stringify(currentGrn)!==JSON.stringify(grnForGroup))throw new BusinessError('STATE_CONFLICT');
        }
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
              reviewLedger: { evaluatedPolicyRevision: tolerancePolicy.updatedAt.toISOString() },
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
                sourceDocumentId: doc.file.sourceDocumentId ?? null,
                rawText: doc.extracted.rawText,
                ocrFields: doc.extracted.ocrFields,
                lineItems: doc.extracted.lineItems,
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
              ...(command.submission?{reason:command.submission.reason,retainedDocumentIds:command.submission.retainedDocumentIds,draftId:command.submission.draftId,groupId:command.submission.groupId,operationId:command.submission.operationId}:{}),
              status: evalResult.recommendedStatus,
              overallStatus: evalResult.overallStatus,
              documentCount: extractedDocs.length,
            },
            createdAt: this.clock.now(),
          },
          context,
        );
        if(parentBundle){const locked=(await this.repository.findBundleRawById(parentBundle.id,context))!;
          await this.repository.saveReviewLedger(parentBundle.id,{...locked.reviewLedger,supersededBy:bundleId},new Date(Math.max(this.clock.now().getTime(),locked.updatedAt.getTime()+1)),context,false);}
        if(command.submission)await command.submission.commit(context,bundleId);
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
    const policy = await this.repository.ensureDefaultTolerancePolicy(actor.organizationId);
    return rows.map(row => {
      const docs = documents.get(row.id) ?? [], match = matches.get(row.id)?.[0], clarifications = threads.get(row.id) ?? [];
      if (actor.role === 'vendor') return { ...projectBundleSummary(row), decisionReason: row.reviewLedger?.publicDecisionReason ?? null, proposedBy: null, decidedBy: null, invoiceTotalVnd: match?.threeWaySummary.invoiceTotalVnd ?? null, currency: null, ...classifyWork(actor.role, row, docs, match, clarifications) };
      const detail: BundleDetailRecord = { bundle: row, vendor: null, documents: docs, lineItems: [], matchResult: match ?? null, clarifications,
        purchaseOrder: evidence.purchaseOrders?.find(p => p.id === row.purchaseOrderId) ?? null, grn: evidence.grns?.find(g => g.id === row.grnId) ?? null };
      const projected = projectSmartDetail(detail, policy), reasons = new Set<import('@pyneath/contracts').WorkReason>();
      for (const blocker of projected.eligibility!.blockers) {
        if (blocker.code === 'ocr' || blocker.code === 'stale_policy' || blocker.code === 'processing') reasons.add('ocr_review');
        if (blocker.code === 'references' || blocker.code === 'invoice') reasons.add('missing_documents');
        if (blocker.code === 'internal_return') reasons.add('internal_return');
        if (blocker.code === 'reevaluation') reasons.add('ocr_review');
        if (blocker.code === 'risk') reasons.add('risk_verification');
        if (blocker.code === 'extraction') reasons.add('extraction_failed');
        if (blocker.code === 'discrepancy' || blocker.code === 'quantity_clarification') reasons.add('discrepancy');
      }
      if (clarifications.some(t => t.status === 'vendor_replied')) reasons.add('response_received');
      if (projected.workflowState === 'ready_to_submit') reasons.add('ready_to_submit');
      const workGroup = projected.workflowState === 'completed' ? 'completed' : projected.workflowState === 'processing' ? 'waiting' : projected.workflowState === 'awaiting_approval' ? 'awaiting_approval' :
        reasons.size === 0 && clarifications.some(t => t.status === 'open') ? 'waiting' : 'needs_action';
      if (workGroup === 'waiting') reasons.add(projected.workflowState === 'processing' ? 'system_processing' : 'awaiting_response');
      return { ...projectBundleSummary(row), correctionRate: projected.correctionRate, reviewRequiredCount: projected.reviewRequiredCount, workflowState: projected.workflowState,
        invoiceTotalVnd: match?.threeWaySummary.invoiceTotalVnd ?? null, currency: null, workGroup, workReasons: workGroup === 'completed' ? [] : [...reasons] };
    });
  }

  async getBundleDetail(actor: AccountIdentity, bundleId: string): Promise<ReconciliationBundleDetail> {
    const detail = await this.repository.getBundleDetail(bundleId);
    if (!detail) throw new BusinessError('NOT_FOUND');
    this.assertBundleReadAccess(actor, detail.bundle);
    if (actor.role === 'vendor') {
      const projected = projectBundleDetail(detail);
      return { ...projected, decisionReason: detail.bundle.reviewLedger?.publicDecisionReason ?? null, proposedBy: null, decidedBy: null,
        matchResult: projected.matchResult ? { ...projected.matchResult, fraudFindings: [], aiTriageSummary: '', aiDraftClarification: '', pipelineTrace: [] } : null };
    }
    return projectSmartDetail(detail, await this.repository.ensureDefaultTolerancePolicy(actor.organizationId));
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

  async editOcrFields(actor: AccountIdentity, bundleId: string, input: OcrFieldEditInput): Promise<ReconciliationBundleDetail> {
    this.assertAdminOrAccountant(actor);
    if (!input.expectedUpdatedAt || !input.documentId) throw new BusinessError('VALIDATION_FAILED');
    const detail = await this.smartReviewService().detail(actor, bundleId);
    const policy = detail.smartReview!.policy;
    const fields = detail.smartReview!.fields.filter(f => f.documentId === input.documentId);
    const items: import('@pyneath/contracts').ReviewCommand['items'] = [];
    for (const [key, value] of Object.entries(input)) {
      if (['documentId', 'expectedUpdatedAt', 'lineItems'].includes(key) || value === undefined) continue;
      const canonical = key === 'vendorTaxCode' ? 'sellerTaxCode' : key;
      const field = fields.find(f => f.fieldKey === canonical);
      if (!field) throw new BusinessError('VALIDATION_FAILED');
      if (field.value !== value) items.push({ fieldKey: canonical, action: 'edit', value: value as string | number });
    }
    for (const line of input.lineItems ?? []) for (const [key, value] of Object.entries(line)) {
      if (key === 'lineNo' || value === undefined) continue;
      const fieldKey = `lineItems.${line.lineNo}.${key}`;
      const field = fields.find(f => f.fieldKey === fieldKey);
      if (!field) throw new BusinessError('VALIDATION_FAILED');
      if (field.value !== value) items.push({ fieldKey, action: 'edit', value: value as string | number });
    }
    if (detail.updatedAt !== input.expectedUpdatedAt) throw new BusinessError('STATE_CONFLICT');
    if (!items.length) return detail;
    return this.smartReviewService().review(actor, bundleId, { documentId: input.documentId,
      expectedUpdatedAt: input.expectedUpdatedAt, expectedPolicyRevision: policy.revision,
      operationId: randomUUID(), group: false, items });
  }

  private smartReviewService(): SmartReviewService {
    return new SmartReviewService(this.repository, this.agentClient, this.transactions, this.clock);
  }
  async reviewOcrFields(actor: AccountIdentity, bundleId: string, input: import('@pyneath/contracts').ReviewCommand) {
    return this.smartReviewService().review(actor, bundleId, input);
  }
  async verifyException(actor: AccountIdentity, bundleId: string, input: import('@pyneath/contracts').ExceptionEvidence) {
    return this.smartReviewService().verifyException(actor, bundleId, input);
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
      const current = await this.repository.findBundleRawById(bundleId, context);
      if (!current) throw new BusinessError('NOT_FOUND');
      this.assertBundleReadAccess(actor, current);
      if (!['approved', 'rejected', 'overridden'].includes(current.status)) {
        const ledger = { ...current.reviewLedger }; delete ledger.exception; delete ledger.proposalKind;
        await this.repository.saveReviewLedger(bundleId, ledger, new Date(Math.max(now.getTime(), current.updatedAt.getTime() + 1)), context, true);
      }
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
      const current = await this.repository.findBundleRawById(found.bundle.id, context);
      if (!current) throw new BusinessError('NOT_FOUND');
      this.assertBundleReadAccess(actor, current);
      if (!['approved', 'rejected', 'overridden'].includes(current.status)) {
        const ledger = { ...current.reviewLedger }; delete ledger.exception; delete ledger.proposalKind;
        await this.repository.saveReviewLedger(found.bundle.id, ledger, new Date(Math.max(now.getTime(), current.updatedAt.getTime() + 1)), context, true);
      }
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

  async revokeDecision(actor: AccountIdentity, bundleId: string, command: RevokeDecision): Promise<ReconciliationBundleDetail> {
    this.assertAdmin(actor);
    command = revokeDecisionSchema.parse(command);
    let replacementId = '';
    await this.transactions.run(async context => {
      const current = await this.repository.findBundleRawById(bundleId, context);
      if (!current) throw new BusinessError('NOT_FOUND');
      this.assertOrgAccess(actor, current.organizationId);
      if (current.reviewLedger?.revocation) {
        const previous = current.reviewLedger.revocation;
        if (previous.operationId !== command.operationId || previous.actorId !== actor.id || previous.reason !== command.reason) throw new BusinessError('STATE_CONFLICT');
        replacementId = previous.replacementId; return;
      }
      if (!['approved','overridden','rejected'].includes(current.status) || current.updatedAt.toISOString() !== command.expectedUpdatedAt) throw new BusinessError('STATE_CONFLICT');
      const detail = await this.repository.getBundleDetail(bundleId, context);
      if (!detail?.matchResult || !current.submittedBy || detail.documents.some(d => d.extractionStatus !== 'extracted')) throw new BusinessError('STATE_CONFLICT');
      replacementId = randomUUID();
      const now = new Date(Math.max(this.clock.now().getTime(), current.updatedAt.getTime() + 1));
      await this.repository.createBundleAggregate({
        bundle: { ...current, id: replacementId, version: current.version + 1, parentBundleId: bundleId,
          status: 'needs_review', fieldCorrectionRate: 0, ocrEditedFieldsCount: 0, ocrTotalFieldsCount: 0,
          editedFieldKeys: [], reviewLedger: { requiresReevaluation: true }, submittedBy: actor.id },
        documents: detail.documents.map(d => ({ ...d, id: randomUUID(), bundleId: replacementId, extractionStatus: 'extracted' as const,
          ocrPayload:{...d.ocrPayload,sourceDocumentId:d.id},editedFields: null })),
        lineItems: detail.lineItems.map(l => ({ ...l, bundleId: replacementId })),
        matchResult: { ...detail.matchResult, bundleId: replacementId },
      }, context);
      await this.repository.appendAuditEvent({ organizationId: actor.organizationId, bundleId: replacementId, actorId: actor.id, actorRole: actor.role,
        action: 'BUNDLE_ADJUSTMENT_CREATED', targetType: 'reconciliation_bundle', targetId: replacementId,
        payload: { sourceBundleId: bundleId, version: current.version + 1, reason: command.reason }, createdAt: now }, context);
      await this.repository.saveReviewLedger(bundleId, { ...current.reviewLedger,
        revocation: { replacementId, actorId: actor.id, reason: command.reason, at: now.toISOString(), operationId: command.operationId } }, now, context, false);
      await this.repository.appendAuditEvent({ organizationId: actor.organizationId, bundleId, actorId: actor.id, actorRole: actor.role,
        action: 'DECISION_REVOKED', targetType: 'reconciliation_bundle', targetId: bundleId,
        payload: { ...command, replacementId, previousDecision: current.status, version: current.version }, createdAt: now }, context);
    });
    return this.getBundleDetail(actor, replacementId);
  }

  async contextualCommand(actor: AccountIdentity, bundleId: string, input: ContextualCommand): Promise<ReconciliationBundleDetail> {
    this.assertAdminOrAccountant(actor);
    input = contextualCommandSchema.parse(input);
    await this.transactions.run(async context => {
      const current = await this.repository.findBundleRawById(bundleId, context);
      if (!current) throw new BusinessError('NOT_FOUND');
      this.assertOrgAccess(actor, current.organizationId);
      const detail = await this.repository.getBundleDetail(bundleId, context);
      if (!detail) throw new BusinessError('NOT_FOUND');
      const ledger = structuredClone(current.reviewLedger ?? {});
      const serialized = JSON.stringify(input);
      const previous = ledger.operations?.[input.operationId];
      if (previous) {
        if (previous.actorId !== actor.id || previous.command !== serialized) throw new BusinessError('STATE_CONFLICT');
        return;
      }
      if (current.reviewLedger?.supersededBy || current.reviewLedger?.revocation || ['approved','overridden','rejected','uploaded','processing'].includes(current.status)) throw new BusinessError('STATE_CONFLICT');
      if (['return','conclude_risk'].includes(input.action)) this.assertAdmin(actor);
      const policy = await this.repository.ensureDefaultTolerancePolicy(actor.organizationId, context);
      if (current.updatedAt.toISOString() !== input.expectedUpdatedAt || policy.updatedAt.toISOString() !== input.expectedPolicyRevision) throw new BusinessError('STATE_CONFLICT');
      if (input.documentIds.some(id => !detail.documents.some(d => d.id === id && d.extractionStatus === 'extracted'))) throw new BusinessError('FORBIDDEN');
      if(input.messageIds?.some(id=>!detail.clarifications.some(t=>t.status==='resolved'&&t.messages.some(m=>m.id===id))))throw new BusinessError('FORBIDDEN');
      const now = new Date(Math.max(this.clock.now().getTime(), current.updatedAt.getTime() + 1));
      const state = ledger.contextual ?? { returned: null, verifications: [], requests: [] };
      const entry = { reason: input.reason, actorId: actor.id, at: now.toISOString() };
      if (input.action === 'return') {
        if (state.returned) throw new BusinessError('STATE_CONFLICT');
        state.returned = entry;
      } else if (input.action === 'resolve_return') {
        if (!state.returned) throw new BusinessError('STATE_CONFLICT');
        state.returned = null;
      } else if (input.action === 'request_risk') state.requests.push(entry);
      else {
        const projected = projectSmartDetail(detail, policy);
        if (!projected.matchResult?.fraudFindings.some(f => findingKey(f) === input.findingKey)) throw new BusinessError('STATE_CONFLICT');
        state.verifications = state.verifications.filter(v => v.findingKey !== input.findingKey);
        ledger.requiresReevaluation = true;
        state.verifications.push({ ...entry, findingKey: input.findingKey!, fingerprint: riskFingerprint(projected, policy.updatedAt.toISOString(), input.messageIds), conclusion: input.conclusion!, documentIds: input.documentIds, ...(input.messageIds?{messageIds:input.messageIds}:{}) });
      }
      ledger.contextual = state;
      ledger.operations = { ...ledger.operations, [input.operationId]: { actorId: actor.id, command: serialized } };
      delete ledger.proposalKind;
      delete ledger.exception;
      await this.repository.saveReviewLedger(bundleId, ledger, now, context, true);
      await this.repository.appendAuditEvent({ organizationId: actor.organizationId, bundleId, actorId: actor.id, actorRole: actor.role,
        action: `CONTEXTUAL_${input.action.toUpperCase()}`, targetType: 'reconciliation_bundle', targetId: bundleId,
        payload: { ...input, version: current.version }, createdAt: now }, context);
    });
    return this.getBundleDetail(actor, bundleId);
  }

  async proposeApproval(
    actor: AccountIdentity,
    bundleId: string,
    options?: string | import('@pyneath/contracts').MakerProposeInput,
  ): Promise<ReconciliationBundleDetail> {
    this.assertAdminOrAccountant(actor);
    const input = typeof options === 'string' ? { note: options } : options ?? {};
    await this.transactions.run(async context => {
      const bundle = await this.repository.findBundleRawById(bundleId, context);
      if (!bundle) throw new BusinessError('NOT_FOUND');
      this.assertOrgAccess(actor, bundle.organizationId);
      const evidence = await this.repository.getBundleDetail(bundleId, context);
      if (!evidence) throw new BusinessError('NOT_FOUND');

      if (bundle.reviewLedger?.supersededBy || bundle.reviewLedger?.revocation || ['approved', 'rejected', 'overridden'].includes(bundle.status)) {
        throw new BusinessError('STATE_CONFLICT');
      }

      const policy = await this.repository.ensureDefaultTolerancePolicy(actor.organizationId, context);
      const eligibility = projectSmartDetail(evidence, policy).eligibility!;
      const kind = input.kind ?? 'normal';
      if (input.expectedUpdatedAt && bundle.updatedAt.toISOString() !== input.expectedUpdatedAt ||
        input.expectedPolicyRevision && policy.updatedAt.toISOString() !== input.expectedPolicyRevision ||
        bundle.proposedBy || bundle.updatedAt.getTime() !== evidence.bundle.updatedAt.getTime() ||
        !(kind === 'normal' ? eligibility.normalAllowed : eligibility.exceptionAllowed)) throw new BusinessError('STATE_CONFLICT');
      const now = new Date(Math.max(this.clock.now().getTime(), bundle.updatedAt.getTime() + 1));
      await this.repository.saveReviewLedger(bundleId, { ...bundle.reviewLedger, proposalKind: kind }, now, context, false);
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
          payload: { note: input.note ?? '', kind, policyRevision: policy.updatedAt.toISOString() },
          createdAt: now,
        },
        context,
      );
    });

    const updated = await this.repository.getBundleDetail(bundleId);
    if (!updated) throw new BusinessError('NOT_FOUND');
    return projectSmartDetail(updated, await this.repository.ensureDefaultTolerancePolicy(actor.organizationId));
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

      if (bundle.reviewLedger?.supersededBy || bundle.reviewLedger?.revocation || ['approved', 'rejected', 'overridden'].includes(bundle.status)) {
        throw new BusinessError('STATE_CONFLICT');
      }


      if (input.expectedUpdatedAt && bundle.updatedAt.toISOString() !== input.expectedUpdatedAt) throw new BusinessError('STATE_CONFLICT');
      if (bundle.updatedAt.getTime() !== evidence.bundle.updatedAt.getTime()) throw new BusinessError('STATE_CONFLICT');
      const policy = await this.repository.ensureDefaultTolerancePolicy(actor.organizationId, context);
      const eligibility = projectSmartDetail(evidence, policy).eligibility!;
      if (input.expectedPolicyRevision && policy.updatedAt.toISOString() !== input.expectedPolicyRevision) throw new BusinessError('STATE_CONFLICT');
      if (input.decision === 'approve' && !eligibility.normalAllowed || input.decision === 'override' && !eligibility.exceptionAllowed) {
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
      await this.repository.saveReviewLedger(bundleId, { ...bundle.reviewLedger, publicDecisionReason: input.publicReason || undefined }, now, context, false);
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
            publicReason: input.publicReason ?? null,
            nextStatus,
            reason: input.reason || '',
            proposedBy: bundle.proposedBy,
            approvalMethod: input.decision === 'reject' ? null : getApprovalMethod(bundle, actor.id),
            selfApprovedByAdmin: input.decision !== 'reject' && bundle.proposedBy === actor.id,
            decidedByUploader: bundle.submittedBy === actor.id,
            policyRevision: policy.updatedAt.toISOString(),
            proposalKind: bundle.reviewLedger?.proposalKind ?? null,
            exceptionEvidence: input.decision === 'override' ? bundle.reviewLedger?.exception ?? null : null,
          },
          createdAt: now,
        },
        context,
      );
    });

    const updated = await this.repository.getBundleDetail(bundleId);
    if (!updated) throw new BusinessError('NOT_FOUND');
    return projectSmartDetail(updated, await this.repository.ensureDefaultTolerancePolicy(actor.organizationId));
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
    const [metrics, allRows] = await Promise.all([this.repository.getPipelineMetrics(actor.organizationId), this.listBundles(actor)]);
    const rows = allRows.filter(r => !r.replacementId);
    const rates = rows.flatMap(row => row.correctionRate == null ? [] : [row.correctionRate]);
    return { ...metrics, fraudAlertsCount: rows.filter(r => r.workReasons?.includes('risk_verification') && r.workGroup !== 'completed').length, approvedTotalVnd: rows.filter(r => ['approved','overridden'].includes(r.status)).reduce((sum,r) => sum + (r.invoiceTotalVnd ?? 0), 0), workflowCounts: { readyToSubmit: rows.filter(r => r.workflowState === 'ready_to_submit').length, awaitingApproval: rows.filter(r => r.workflowState === 'awaiting_approval').length, needsAction: rows.filter(r => r.workflowState === 'needs_action').length }, queueCounts: { ...metrics.queueCounts, proposed_approval: rows.filter(r => r.workflowState === 'awaiting_approval').length }, avgFieldCorrectionRate: rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null };
  }
}
