import type {
  BundleStatus,
  DiscrepancyItem,
  DocType,
  FraudFlag,
  OcrBoundingBox,
  OverallMatchStatus,
  PipelineMetrics,
  PipelineTraceStep,
  ReconciliationSseEvent,
  RiskLevel,
  SemanticMatch,
  ShowcaseScenario,
  ThreeWaySummary,
  XmlParsedFields,
} from '@pyneath/contracts';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';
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

export interface WorkEvidence {
  documents: DocumentRecord[];
  matches: MatchResultRecord[];
  threads: ClarificationThreadRecord[];
  purchaseOrders?: PurchaseOrderRecord[];
  grns?: GrnRecord[];
}

export interface StoredObject {
  storageKey: string;
  storageBackend: 's3' | 'local';
  sha256: string;
  byteSize: number;
}

export interface DocumentStoragePort {
  planObject?(input: {organizationId:string;bundleId:string;filename:string;content:Buffer}):StoredObject;
  deleteObject?(storageKey:string,storageBackend:'s3'|'local'):Promise<void>;
  putObject(input: {
    organizationId: string;
    bundleId: string;
    filename: string;
    mimeType: string;
    content: Buffer;
    storageKey?: string;
  }): Promise<StoredObject>;
  getObject(storageKey: string, storageBackend: 's3' | 'local'): Promise<Buffer>;
}

export const DOCUMENT_STORAGE = Symbol('DOCUMENT_STORAGE');

export interface ExtractedZipFile {
  filename: string;
  mimeType: string;
  content: Buffer;
}

export interface ZipExtractorPort {
  extract(buffer: Buffer): ExtractedZipFile[];
}

export const ZIP_EXTRACTOR = Symbol('ZIP_EXTRACTOR');

export interface ExtractedLineItemInput {
  lineNo: number;
  sku?: string;
  description: string;
  unit: string;
  quantity: number;
  unitPriceVnd: number;
  vatRate: number;
  vatAmountVnd: number;
  lineTotalVnd: number;
  confidence: number;
}

export interface ExtractDocumentOutput {
  docType: DocType;
  extractionProvider: string;
  rawText: string;
  ocrFields: Record<string, unknown>;
  boundingBoxes: OcrBoundingBox[];
  xmlParsedFields: XmlParsedFields | null;
  lineItems: ExtractedLineItemInput[];
  overallConfidence: number;
  warnings: string[];
}

export interface EvaluateBundleInput {
  requireAuthoritativeEvaluation?: boolean;
  bundleId: string;
  organizationId: string;
  documents: Array<{
    documentId: string;
    filename: string;
    docType: DocType;
    xmlParsedFields: XmlParsedFields | null;
    ocrFields: Record<string, unknown>;
    editedFields: Record<string, unknown>;
    lineItems: ExtractedLineItemInput[];
    sha256: string;
    boundingBoxes: OcrBoundingBox[];
    requiredReviewKeys?: string[];
    confirmedReviewKeys?: string[];
  }>;
  purchaseOrder: {
    id: string;
    poNumber: string;
    vendorTaxCode: string;
    currency: string;
    subtotalVnd: number;
    vatVnd: number;
    totalVnd: number;
    lineItems: Array<{
      id: string;
      lineNo: number;
      sku: string;
      description: string;
      unit: string;
      quantity: number;
      unitPriceVnd: number;
      vatRate: number;
      lineTotalVnd: number;
    }>;
  } | null;
  grn: {
    id: string;
    grnNumber: string;
    warehouse: string;
    lineItems: Array<{
      id: string;
      poLineItemId: string | null;
      lineNo: number;
      description: string;
      receivedQty: number;
      unit: string;
    }>;
  } | null;
  tolerancePolicy: {
    ocrRequiredThreshold?: number;
    name: string;
    priceTolerancePct: number;
    qtyTolerancePct: number;
    amountToleranceVnd: number;
    autoApproveMaxVnd: number;
  };
  verifiedBankAccounts: Array<{
    bankName: string;
    accountNumber: string;
    accountHolder: string;
    isVerified: boolean;
    isPrimary: boolean;
  }>;
  mstWatchlist: Array<{
    taxCode: string;
    companyName: string;
    riskLevel: 'high' | 'critical';
    reason: string;
  }>;
  existingInvoiceKeys: string[];
  existingDocHashes: string[];
}

export interface EvaluateBundleOutput {
  recommendedStatus: BundleStatus;
  overallStatus: OverallMatchStatus;
  riskLevel: RiskLevel;
  threeWaySummary: ThreeWaySummary;
  discrepancies: DiscrepancyItem[];
  fraudFindings: FraudFlag[];
  semanticMatches: SemanticMatch[];
  aiTriageSummary: string;
  aiDraftClarification: string;
  pipelineTrace: PipelineTraceStep[];
}

export interface AgentClientPort {
  extractDocument(input: {
    filename: string;
    mimeType: string;
    docType: DocType;
    content: Buffer;
  }): Promise<ExtractDocumentOutput>;
  evaluateBundle(input: EvaluateBundleInput): Promise<EvaluateBundleOutput>;
  getShowcaseScenarios(): Promise<ShowcaseScenario[]>;
  downloadShowcaseFile(
    scenarioId: string,
    filename: string,
  ): Promise<{ filename: string; mimeType: string; content: Buffer } | undefined>;
}

export const AGENT_CLIENT = Symbol('AGENT_CLIENT');

export interface ReconciliationEventsPort {
  emit(bundleId: string, event: ReconciliationSseEvent): void;
  subscribe(bundleId: string, listener: (event: ReconciliationSseEvent) => void): () => void;
}

export const RECONCILIATION_EVENTS = Symbol('RECONCILIATION_EVENTS');

export interface BundleDetailRecord {
  bundle: BundleRecord;
  vendor: VendorRecord | null;
  purchaseOrder: PurchaseOrderRecord | null;
  grn: GrnRecord | null;
  documents: DocumentRecord[];
  lineItems: InvoiceLineItemRecord[];
  matchResult: MatchResultRecord | null;
  clarifications: ClarificationThreadRecord[];
}

export interface AppendAuditEventInput {
  organizationId: string;
  bundleId: string | null;
  actorId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  payload: Record<string, unknown>;
  createdAt?: Date;
}

export interface ReconciliationRepository {
  saveReviewLedger(bundleId: string, ledger: import('@pyneath/contracts').ReviewLedger, now: Date, context: TransactionContext, resetProposal?: boolean): Promise<void>;
  // Master data
  listVendors(organizationId: string): Promise<VendorRecord[]>;
  findVendorById(vendorId: string, context?: TransactionContext): Promise<VendorRecord | undefined>;
  findVendorByTaxCode(organizationId: string, taxCode: string): Promise<VendorRecord | undefined>;
  createVendor(
    input: { organizationId: string; code: string; name: string; taxCode: string; email: string },
    context?: TransactionContext,
  ): Promise<VendorRecord | undefined>;

  listVendorBankAccounts(organizationId: string, vendorId: string): Promise<VendorBankAccountRecord[]>;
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
  ): Promise<VendorBankAccountRecord>;

  listMstWatchlist(organizationId: string): Promise<MstWatchlistRecord[]>;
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
  ): Promise<MstWatchlistRecord | undefined>;
  deleteMstWatchlistEntry(organizationId: string, entryId: string, context?: TransactionContext): Promise<boolean>;

  listTolerancePolicies(organizationId: string): Promise<TolerancePolicyRecord[]>;
  ensureDefaultTolerancePolicy(organizationId: string, context?: TransactionContext): Promise<TolerancePolicyRecord>;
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
  ): Promise<TolerancePolicyRecord>;

  listPurchaseOrders(organizationId: string): Promise<PurchaseOrderRecord[]>;
  findPurchaseOrderById(poId: string, context?: TransactionContext): Promise<PurchaseOrderRecord | undefined>;
  findPurchaseOrderByNumber(organizationId: string, poNumber: string): Promise<PurchaseOrderRecord | undefined>;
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
  ): Promise<PurchaseOrderRecord | undefined>;

  listGrns(organizationId: string): Promise<GrnRecord[]>;
  findGrnById(grnId: string, context?: TransactionContext): Promise<GrnRecord | undefined>;
  findGrnByPoId(organizationId: string, purchaseOrderId: string): Promise<GrnRecord | undefined>;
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
  ): Promise<GrnRecord | undefined>;

  // Bundles & Documents
  listBundles(
    organizationId: string,
    filters?: { vendorId?: string; status?: BundleStatus },
  ): Promise<BundleRecord[]>;
  listWorkEvidence(organizationId: string, bundleIds: string[]): Promise<WorkEvidence>;
  findBundleRawById(bundleId: string, lockForUpdate?: TransactionContext): Promise<BundleRecord | undefined>;
  getBundleDetail(bundleId: string, context?: TransactionContext): Promise<BundleDetailRecord | undefined>;
  findDocumentById(documentId: string): Promise<{ document: DocumentRecord; bundle: BundleRecord } | undefined>;
  findExistingDuplicateInputs(
    organizationId: string,
    excludeLineageBundleIds: string[],
  ): Promise<{ existingInvoiceKeys: string[]; existingDocHashes: string[] }>;

  createBundleAggregate(
    input: {
      bundle: {
        id: string;
        organizationId: string;
        vendorId: string;
        purchaseOrderId: string | null;
        grnId: string | null;
        bundleCode: string;
        version: number;
        parentBundleId: string | null;
        invoiceNumber: string | null;
        invoiceSeries: string | null;
        vendorTaxCode: string | null;
        status: BundleStatus;
        riskLevel: RiskLevel;
        fieldCorrectionRate: number;
        ocrEditedFieldsCount: number;
        ocrTotalFieldsCount: number;
        editedFieldKeys: string[];
        reviewLedger?: import('@pyneath/contracts').ReviewLedger;
        submittedBy: string;
      };
      documents: Array<{
        id: string;
        organizationId: string;
        bundleId: string;
        docType: DocType;
        filename: string;
        mimeType: string;
        byteSize: number;
        sha256: string;
        storageKey: string;
        storageBackend: 's3' | 'local';
        extractionStatus: 'extracted' | 'failed';
        extractionProvider: string | null;
        ocrPayload: Record<string, unknown> | null;
        boundingBoxes: OcrBoundingBox[];
        xmlParsedFields: XmlParsedFields | null;
        editedFields: Record<string, unknown> | null;
      }>;
      lineItems: Array<{
        bundleId: string;
        organizationId: string;
        lineNo: number;
        description: string;
        unit: string;
        quantity: number;
        unitPriceVnd: number;
        vatRate: number;
        vatAmountVnd: number;
        lineTotalVnd: number;
        confidence: number;
        matchedPoLineId: string | null;
        matchedGrnLineId: string | null;
        semanticScore: number | null;
        matchExplanation: string | null;
      }>;
      matchResult: {
        bundleId: string;
        organizationId: string;
        overallStatus: OverallMatchStatus;
        threeWaySummary: ThreeWaySummary;
        discrepancies: DiscrepancyItem[];
        fraudFindings: FraudFlag[];
        semanticMatches: SemanticMatch[];
        aiTriageSummary: string;
        aiDraftClarification: string;
        pipelineTrace: PipelineTraceStep[];
      };
    },
    context: TransactionContext,
  ): Promise<void>;

  updateBundleAfterOcrEdit(
    input: {
      bundleId: string;
      documentId: string;
      editedFields: Record<string, unknown>;
      status: BundleStatus;
      riskLevel: RiskLevel;
      invoiceNumber: string | null;
      invoiceSeries: string | null;
      vendorTaxCode: string | null;
      editedFieldKeys: string[];
      ocrEditedFieldsCount: number;
      ocrTotalFieldsCount: number;
      fieldCorrectionRate: number;
      lineItems: Array<{
        id?: string;
        lineNo: number;
        description: string;
        unit: string;
        quantity: number;
        unitPriceVnd: number;
        vatRate: number;
        vatAmountVnd: number;
        lineTotalVnd: number;
        confidence: number;
        matchedPoLineId: string | null;
        matchedGrnLineId: string | null;
        semanticScore: number | null;
        matchExplanation: string | null;
      }>;
      matchResult: {
        overallStatus: OverallMatchStatus;
        threeWaySummary: ThreeWaySummary;
        discrepancies: DiscrepancyItem[];
        fraudFindings: FraudFlag[];
        semanticMatches: SemanticMatch[];
        aiTriageSummary: string;
        aiDraftClarification: string;
        pipelineTrace: PipelineTraceStep[];
      };
      updatedAt: Date;
    },
    context: TransactionContext,
  ): Promise<void>;

  proposeBundleApproval(
    bundleId: string,
    proposedBy: string,
    now: Date,
    context: TransactionContext,
  ): Promise<void>;

  decideBundle(
    input: {
      bundleId: string;
      status: 'approved' | 'rejected' | 'overridden';
      decidedBy: string;
      decisionReason: string | null;
      decidedAt: Date;
    },
    context: TransactionContext,
  ): Promise<void>;

  // Clarifications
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
  ): Promise<ClarificationThreadRecord>;

  findClarificationThreadById(
    threadId: string,
  ): Promise<{ thread: ClarificationThreadRecord; bundle: BundleRecord } | undefined>;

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
  ): Promise<{ message: ClarificationMessageRecord; thread: ClarificationThreadRecord }>;

  // Audit & Metrics
  appendAuditEvent(input: AppendAuditEventInput, context: TransactionContext): Promise<AuditEventRecord>;
  listAuditEvents(organizationId: string, order?: 'asc' | 'desc'): Promise<AuditEventRecord[]>;
  getPipelineMetrics(organizationId: string): Promise<PipelineMetrics>;

  recordShowcaseEvalSession(
    input: {
      organizationId: string;
      adminEmail: string;
      accountantEmail: string;
      vendorEmail: string;
    },
    context: TransactionContext,
  ): Promise<void>;
}

export const RECONCILIATION_REPOSITORY = Symbol('RECONCILIATION_REPOSITORY');
