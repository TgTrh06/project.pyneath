import { contextualStateSchema } from './contextual-decision';
import { z } from 'zod';
import { accountRoleSchema, taxCodeSchema } from './identity';
import { dateTimeSchema, idSchema, vndAmountSchema } from './shared';
import { approvalEligibilitySchema, smartReviewSchema } from './smart-review';

export const bundleStatusSchema = z.enum([
  'uploaded',
  'processing',
  'needs_review',
  'discrepancy',
  'fraud_flagged',
  'proposed_approval',
  'approved',
  'rejected',
  'overridden',
]);
export type BundleStatus = z.infer<typeof bundleStatusSchema>;

export const riskLevelSchema = z.enum(['low', 'medium', 'high', 'critical']);
export type RiskLevel = z.infer<typeof riskLevelSchema>;

export const docTypeSchema = z.enum([
  'invoice_xml',
  'invoice_pdf',
  'invoice_image',
  'po_pdf',
  'grn_pdf',
  'delivery_note',
  'supporting_doc',
]);
export type DocType = z.infer<typeof docTypeSchema>;

export const extractionStatusSchema = z.enum(['pending', 'extracted', 'failed']);
export type ExtractionStatus = z.infer<typeof extractionStatusSchema>;

export const overallMatchStatusSchema = z.enum([
  'matched',
  'tolerance_pass',
  'mismatch',
  'fraud_blocked',
]);
export type OverallMatchStatus = z.infer<typeof overallMatchStatusSchema>;

export const fraudCodeSchema = z.enum([
  'XML_PDF_TAMPER',
  'DUPLICATE_INVOICE',
  'MST_CHECKSUM_INVALID',
  'MST_WATCHLIST_HIT',
  'BANK_ACCOUNT_CHANGED',
  'VAT_FORMULA_MISMATCH',
  'MISSING_DIGITAL_SIGNATURE',
]);
export type FraudCode = z.infer<typeof fraudCodeSchema>;

export const fraudSeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);
export type FraudSeverity = z.infer<typeof fraudSeveritySchema>;

export const clarificationStatusSchema = z.enum(['open', 'vendor_replied', 'resolved']);
export type ClarificationStatus = z.infer<typeof clarificationStatusSchema>;

export const ocrBoundingBoxSchema = z.object({
  id: z.string(),
  fieldKey: z.string(),
  page: z.number().int().min(1),
  text: z.string(),
  source: z.enum(['measured', 'synthetic', 'unknown']).optional(),
  coordinateSpace: z.literal('normalized-top-left').nullable().optional(),
  rotation: z.number().nullable().optional(),
  mapping: z.enum(['unique', 'ambiguous', 'unmapped']).optional(),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  confidence: z.number().min(0).max(1),
  needsReview: z.boolean(),
});
export type OcrBoundingBox = z.infer<typeof ocrBoundingBoxSchema>;

export const xmlLineItemSchema = z.object({
  lineNo: z.number().int().min(1),
  sku: z.string().default(''),
  description: z.string(),
  unit: z.string().default('cái'),
  quantity: z.number().nonnegative(),
  unitPriceVnd: vndAmountSchema,
  vatRate: z.number().min(0).max(100),
  vatAmountVnd: vndAmountSchema,
  lineTotalVnd: vndAmountSchema,
});
export type XmlLineItem = z.infer<typeof xmlLineItemSchema>;

export const xmlParsedFieldsSchema = z.object({
  invoiceNumber: z.string().nullable().default(null),
  invoiceSeries: z.string().nullable().default(null),
  templateCode: z.string().nullable().default(null),
  issueDate: z.string().nullable().default(null),
  sellerName: z.string().nullable().default(null),
  sellerTaxCode: z.string().nullable().default(null),
  buyerName: z.string().nullable().default(null),
  buyerTaxCode: z.string().nullable().default(null),
  sellerBankAccount: z.string().nullable().default(null),
  sellerBankName: z.string().nullable().default(null),
  currency: z.string().default('VND'),
  subtotalVnd: vndAmountSchema.nullable().default(null),
  vatRate: z.number().min(0).max(100).nullable().default(null),
  vatAmountVnd: vndAmountSchema.nullable().default(null),
  totalVnd: vndAmountSchema.nullable().default(null),
  hasDigitalSignature: z.boolean().default(false),
  signatureValid: z.boolean().default(false),
  signatureSubject: z.string().nullable().default(null),
  vatFormulaValid: z.boolean().default(false),
  lineItems: z.array(xmlLineItemSchema).default([]),
});
export type XmlParsedFields = z.infer<typeof xmlParsedFieldsSchema>;

export const fraudFlagSchema = z.object({
  code: fraudCodeSchema,
  severity: fraudSeveritySchema,
  titleVi: z.string(),
  detailVi: z.string(),
  evidence: z.record(z.string(), z.unknown()).default({}),
});
export type FraudFlag = z.infer<typeof fraudFlagSchema>;

export const discrepancySchema = z.object({
  code: z.string(),
  severity: z.enum(['low', 'medium', 'high']),
  field: z.string(),
  poValue: z.string().nullable().default(null),
  grnValue: z.string().nullable().default(null),
  invoiceValue: z.string().nullable().default(null),
  deltaVnd: vndAmountSchema.nullable().default(null),
  withinTolerance: z.boolean(),
  messageVi: z.string(),
});
export type DiscrepancyItem = z.infer<typeof discrepancySchema>;

export const semanticMatchSchema = z.object({
  invoiceLineNo: z.number().int().min(1),
  poLineId: z.string().nullable().default(null),
  poLineNo: z.number().int().min(1).nullable().default(null),
  grnLineId: z.string().nullable().default(null),
  similarityScore: z.number().min(0).max(1),
  status: z.enum(['matched', 'partial', 'unmatched']),
  explanationVi: z.string(),
});
export type SemanticMatch = z.infer<typeof semanticMatchSchema>;

export const threeWaySummarySchema = z.object({
  poMatched: z.boolean(),
  grnMatched: z.boolean(),
  poTotalVnd: vndAmountSchema.nullable().default(null),
  invoiceSubtotalVnd: vndAmountSchema.nullable().default(null),
  invoiceVatVnd: vndAmountSchema.nullable().default(null),
  invoiceTotalVnd: vndAmountSchema.nullable().default(null),
  totalDeltaVnd: vndAmountSchema.default(0),
  withinTolerance: z.boolean(),
  matchedLinesCount: z.number().int().nonnegative().default(0),
  totalLinesCount: z.number().int().nonnegative().default(0),
});
export type ThreeWaySummary = z.infer<typeof threeWaySummarySchema>;

export const pipelineTraceStepSchema = z.object({
  step: z.string(),
  status: z.enum(['ok', 'warning', 'error']),
  durationMs: z.number().nonnegative(),
  detail: z.string(),
  timestamp: z.string(),
});
export type PipelineTraceStep = z.infer<typeof pipelineTraceStepSchema>;

// --- Master Data ---

export const vendorSchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  code: z.string(),
  name: z.string(),
  taxCode: z.string(),
  email: z.string(),
  status: z.enum(['active', 'suspended']),
  createdAt: dateTimeSchema,
});
export type Vendor = z.infer<typeof vendorSchema>;

export const createVendorSchema = z
  .object({
    code: z.string().trim().min(2).max(40),
    name: z.string().trim().min(2).max(200),
    taxCode: taxCodeSchema,
    email: z.string().trim().toLowerCase().max(320).pipe(z.email()),
  })
  .strict();
export type CreateVendorInput = z.infer<typeof createVendorSchema>;

export const vendorBankAccountSchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  vendorId: idSchema,
  bankName: z.string(),
  accountNumber: z.string(),
  accountHolder: z.string(),
  isVerified: z.boolean(),
  isPrimary: z.boolean(),
  verifiedBy: idSchema.nullable(),
  verifiedAt: dateTimeSchema.nullable(),
  createdAt: dateTimeSchema,
});
export type VendorBankAccount = z.infer<typeof vendorBankAccountSchema>;

export const createVendorBankAccountSchema = z
  .object({
    bankName: z.string().trim().min(2).max(160),
    accountNumber: z.string().trim().min(4).max(64),
    accountHolder: z.string().trim().min(2).max(160),
    isVerified: z.boolean().default(true),
    isPrimary: z.boolean().default(false),
  })
  .strict();
export type CreateVendorBankAccountInput = z.infer<typeof createVendorBankAccountSchema>;

export const mstWatchlistEntrySchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  taxCode: z.string(),
  companyName: z.string(),
  riskLevel: z.enum(['high', 'critical']),
  reason: z.string(),
  createdBy: idSchema.nullable(),
  createdAt: dateTimeSchema,
});
export type MstWatchlistEntry = z.infer<typeof mstWatchlistEntrySchema>;

export const createMstWatchlistEntrySchema = z
  .object({
    taxCode: z.string().trim().min(10).max(20),
    companyName: z.string().trim().max(200).default(''),
    riskLevel: z.enum(['high', 'critical']).default('critical'),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
export type CreateMstWatchlistEntryInput = z.infer<typeof createMstWatchlistEntrySchema>;

export const tolerancePolicySchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  name: z.string(),
  ocrRequiredThreshold: z.number().int().min(50).max(99).optional(),
  exceptionCodes: z.array(z.string()).optional(),
  priceTolerancePct: z.number().min(0).max(100),
  qtyTolerancePct: z.number().min(0).max(100),
  amountToleranceVnd: vndAmountSchema,
  autoApproveMaxVnd: vndAmountSchema,
  isDefault: z.boolean(),
  updatedAt: dateTimeSchema,
});
export type TolerancePolicy = z.infer<typeof tolerancePolicySchema>;

export const upsertTolerancePolicySchema = z
  .object({
    ocrRequiredThreshold: z.number().int().min(50).max(99).optional(),
    exceptionCodes: z.array(z.enum(['UNIT_PRICE_MISMATCH', 'QTY_PO_MISMATCH', 'QTY_EXCEEDS_GRN', 'TOTAL_AMOUNT_MISMATCH'])).max(4).optional(),
    name: z.string().trim().min(2).max(120).default('Chính sách mặc định'),
    priceTolerancePct: z.number().min(0).max(100),
    qtyTolerancePct: z.number().min(0).max(100),
    amountToleranceVnd: vndAmountSchema.nonnegative(),
    autoApproveMaxVnd: vndAmountSchema.nonnegative().default(0),
    isDefault: z.boolean().default(true),
  })
  .strict();
export type UpsertTolerancePolicyInput = z.infer<typeof upsertTolerancePolicySchema>;

export const poLineItemSchema = z.object({
  id: idSchema,
  purchaseOrderId: idSchema,
  lineNo: z.number().int().min(1),
  sku: z.string(),
  description: z.string(),
  unit: z.string(),
  quantity: z.number().nonnegative(),
  unitPriceVnd: vndAmountSchema,
  vatRate: z.number().min(0).max(100),
  lineTotalVnd: vndAmountSchema,
});
export type PoLineItem = z.infer<typeof poLineItemSchema>;

export const purchaseOrderSchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  vendorId: idSchema,
  poNumber: z.string(),
  currency: z.string(),
  subtotalVnd: vndAmountSchema,
  vatVnd: vndAmountSchema,
  totalVnd: vndAmountSchema,
  status: z.string(),
  issuedAt: dateTimeSchema,
  createdAt: dateTimeSchema,
  lineItems: z.array(poLineItemSchema).default([]),
});
export type PurchaseOrder = z.infer<typeof purchaseOrderSchema>;

export const createPurchaseOrderSchema = z
  .object({
    vendorId: idSchema,
    poNumber: z.string().trim().min(2).max(80),
    currency: z.string().trim().min(3).max(8).default('VND'),
    issuedAt: dateTimeSchema.optional(),
    lineItems: z
      .array(
        z
          .object({
            lineNo: z.number().int().min(1),
            sku: z.string().trim().max(80).default(''),
            description: z.string().trim().min(1).max(500),
            unit: z.string().trim().min(1).max(40).default('cái'),
            quantity: z.number().positive(),
            unitPriceVnd: vndAmountSchema.nonnegative(),
            vatRate: z.number().min(0).max(100).default(10),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();
export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderSchema>;

export const grnLineItemSchema = z.object({
  id: idSchema,
  grnId: idSchema,
  poLineItemId: idSchema.nullable(),
  lineNo: z.number().int().min(1),
  description: z.string(),
  receivedQty: z.number().nonnegative(),
  unit: z.string(),
});
export type GrnLineItem = z.infer<typeof grnLineItemSchema>;

export const goodsReceiptNoteSchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  purchaseOrderId: idSchema,
  vendorId: idSchema,
  grnNumber: z.string(),
  warehouse: z.string(),
  receivedAt: dateTimeSchema,
  createdAt: dateTimeSchema,
  lineItems: z.array(grnLineItemSchema).default([]),
});
export type GoodsReceiptNote = z.infer<typeof goodsReceiptNoteSchema>;

export const createGrnSchema = z
  .object({
    purchaseOrderId: idSchema,
    grnNumber: z.string().trim().min(2).max(80),
    warehouse: z.string().trim().min(1).max(160).default('Kho Trung Tâm'),
    receivedAt: dateTimeSchema.optional(),
    lineItems: z
      .array(
        z
          .object({
            poLineItemId: idSchema.nullable().optional(),
            lineNo: z.number().int().min(1),
            description: z.string().trim().min(1).max(500),
            receivedQty: z.number().nonnegative(),
            unit: z.string().trim().min(1).max(40).default('cái'),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();
export type CreateGrnInput = z.infer<typeof createGrnSchema>;

// --- Bundles, Documents, OCR Edits, Clarifications & Maker-Checker ---

export const reconciliationDocumentSchema = z.object({
  id: idSchema,
  bundleId: idSchema,
  docType: docTypeSchema,
  filename: z.string(),
  mimeType: z.string(),
  byteSize: z.number().int().nonnegative(),
  sha256: z.string(),
  storageBackend: z.enum(['s3', 'local']),
  extractionStatus: extractionStatusSchema,
  extractionProvider: z.string().nullable(),
  ocrPayload: z.record(z.string(), z.unknown()).nullable(),
  boundingBoxes: z.array(ocrBoundingBoxSchema),
  xmlParsedFields: xmlParsedFieldsSchema.nullable(),
  editedFields: z.record(z.string(), z.unknown()).nullable(),
  createdAt: dateTimeSchema,
});
export type ReconciliationDocument = z.infer<typeof reconciliationDocumentSchema>;

export const invoiceLineItemSchema = z.object({
  id: idSchema,
  bundleId: idSchema,
  lineNo: z.number().int().min(1),
  description: z.string(),
  unit: z.string(),
  quantity: z.number(),
  unitPriceVnd: vndAmountSchema,
  vatRate: z.number(),
  vatAmountVnd: vndAmountSchema,
  lineTotalVnd: vndAmountSchema,
  confidence: z.number().min(0).max(1),
  matchedPoLineId: idSchema.nullable(),
  matchedGrnLineId: idSchema.nullable(),
  semanticScore: z.number().min(0).max(1).nullable(),
  matchExplanation: z.string().nullable(),
});
export type InvoiceLineItem = z.infer<typeof invoiceLineItemSchema>;

export const matchResultSchema = z.object({
  id: idSchema,
  bundleId: idSchema,
  overallStatus: overallMatchStatusSchema,
  threeWaySummary: threeWaySummarySchema,
  discrepancies: z.array(discrepancySchema),
  fraudFindings: z.array(fraudFlagSchema),
  semanticMatches: z.array(semanticMatchSchema),
  aiTriageSummary: z.string(),
  aiDraftClarification: z.string(),
  pipelineTrace: z.array(pipelineTraceStepSchema),
  computedAt: dateTimeSchema,
});
export type MatchResult = z.infer<typeof matchResultSchema>;

export const clarificationMessageSchema = z.object({
  id: idSchema,
  threadId: idSchema,
  authorId: idSchema.nullable(),
  authorRole: z.string(),
  body: z.string(),
  isAiDraft: z.boolean(),
  createdAt: dateTimeSchema,
});
export type ClarificationMessage = z.infer<typeof clarificationMessageSchema>;

export const clarificationThreadSchema = z.object({
  id: idSchema,
  bundleId: idSchema,
  invoiceLineItemId: idSchema.nullable(),
  subject: z.string(),
  status: clarificationStatusSchema,
  createdBy: idSchema.nullable(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
  messages: z.array(clarificationMessageSchema).default([]),
});
export type ClarificationThread = z.infer<typeof clarificationThreadSchema>;

export const createClarificationThreadSchema = z
  .object({
    invoiceLineItemId: idSchema.nullable().optional(),
    subject: z.string().trim().min(2).max(240),
    body: z.string().trim().min(2).max(4000),
    isAiDraft: z.boolean().default(false),
  })
  .strict();
export type CreateClarificationThreadInput = z.infer<typeof createClarificationThreadSchema>;

export const createClarificationMessageSchema = z
  .object({
    body: z.string().trim().min(1).max(4000),
    resolve: z.boolean().optional(),
  })
  .strict();
export type CreateClarificationMessageInput = z.infer<typeof createClarificationMessageSchema>;

export const workGroupSchema = z.enum(['needs_action', 'awaiting_approval', 'waiting', 'completed']);
export const workReasonSchema = z.enum(['ocr_review', 'extraction_failed', 'missing_documents', 'discrepancy', 'risk_verification', 'internal_return', 'response_received', 'ready_to_submit', 'reply_required', 'system_processing', 'awaiting_response']);
export type WorkGroup = z.infer<typeof workGroupSchema>;
export type WorkReason = z.infer<typeof workReasonSchema>;

export const reconciliationBundleSummarySchema = z.object({
  replacementId: idSchema.optional(),
  id: idSchema,
  organizationId: idSchema,
  vendorId: idSchema,
  vendorName: z.string().optional(),
  invoiceTotalVnd: vndAmountSchema.nullable().optional(),
  currency: z.string().nullable().optional(),
  workGroup: workGroupSchema.optional(),
  workReasons: z.array(workReasonSchema).optional(),
  purchaseOrderId: idSchema.nullable(),
  grnId: idSchema.nullable(),
  bundleCode: z.string(),
  version: z.number().int().min(1),
  parentBundleId: idSchema.nullable(),
  invoiceNumber: z.string().nullable(),
  invoiceSeries: z.string().nullable(),
  vendorTaxCode: z.string().nullable(),
  status: bundleStatusSchema,
  riskLevel: riskLevelSchema,
  fieldCorrectionRate: z.number().min(0).max(1),
  correctionRate: z.number().min(0).max(1).nullable().optional(),
  reviewRequiredCount: z.number().int().nonnegative().optional(),
  workflowState: z.enum(['processing', 'needs_action', 'ready_to_submit', 'awaiting_approval', 'completed']).optional(),
  ocrEditedFieldsCount: z.number().int().nonnegative(),
  ocrTotalFieldsCount: z.number().int().nonnegative(),
  editedFieldKeys: z.array(z.string()),
  submittedBy: idSchema.nullable(),
  proposedBy: idSchema.nullable(),
  proposedAt: dateTimeSchema.nullable(),
  decidedBy: idSchema.nullable(),
  decisionReason: z.string().nullable(),
  decidedAt: dateTimeSchema.nullable(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
});
export type ReconciliationBundleSummary = z.infer<typeof reconciliationBundleSummarySchema>;

export const reconciliationBundleDetailSchema = reconciliationBundleSummarySchema.extend({
  contextual: contextualStateSchema.optional(),
  smartReview: smartReviewSchema.optional(),
  eligibility: approvalEligibilitySchema.optional(),
  vendor: vendorSchema.nullable().optional(),
  purchaseOrder: purchaseOrderSchema.nullable().optional(),
  grn: goodsReceiptNoteSchema.nullable().optional(),
  documents: z.array(reconciliationDocumentSchema),
  lineItems: z.array(invoiceLineItemSchema),
  matchResult: matchResultSchema.nullable(),
  clarifications: z.array(clarificationThreadSchema),
});
export type ReconciliationBundleDetail = z.infer<typeof reconciliationBundleDetailSchema>;

export const ocrLineItemEditSchema = z
  .object({
    lineNo: z.number().int().min(1),
    description: z.string().trim().min(1).max(500).optional(),
    quantity: z.number().nonnegative().optional(),
    unitPriceVnd: vndAmountSchema.nonnegative().optional(),
    vatRate: z.number().min(0).max(100).optional(),
    lineTotalVnd: vndAmountSchema.nonnegative().optional(),
  })
  .strict();
export type OcrLineItemEdit = z.infer<typeof ocrLineItemEditSchema>;

export const ocrFieldEditSchema = z
  .object({
    documentId: idSchema.optional(),
    expectedUpdatedAt: dateTimeSchema.optional(),
    invoiceNumber: z.string().trim().max(80).optional(),
    invoiceSeries: z.string().trim().max(40).optional(),
    issueDate: z.string().trim().max(40).optional(),
    vendorTaxCode: z.string().trim().max(32).optional(),
    sellerBankAccount: z.string().trim().max(64).optional(),
    subtotalVnd: vndAmountSchema.nonnegative().optional(),
    vatAmountVnd: vndAmountSchema.nonnegative().optional(),
    totalVnd: vndAmountSchema.nonnegative().optional(),
    lineItems: z.array(ocrLineItemEditSchema).optional(),
  })
  .strict()
  .refine(
    value =>
      value.invoiceNumber !== undefined ||
      value.invoiceSeries !== undefined ||
      value.issueDate !== undefined ||
      value.vendorTaxCode !== undefined ||
      value.sellerBankAccount !== undefined ||
      value.subtotalVnd !== undefined ||
      value.vatAmountVnd !== undefined ||
      value.totalVnd !== undefined ||
      (value.lineItems !== undefined && value.lineItems.length > 0),
    { message: 'Phải có ít nhất một trường OCR được chỉnh sửa' },
  );
export type OcrFieldEditInput = z.infer<typeof ocrFieldEditSchema>;

export const makerProposeSchema = z
  .object({
    note: z.string().trim().max(1000).optional(),
    kind: z.enum(['normal', 'exception']).optional(),
    expectedUpdatedAt: dateTimeSchema.optional(),
    expectedPolicyRevision: dateTimeSchema.optional(),
  })
  .strict();
export type MakerProposeInput = z.infer<typeof makerProposeSchema>;

export const checkerDecisionSchema = z
  .object({
    decision: z.enum(['approve', 'reject', 'override']),
    publicReason: z.string().trim().max(2000).optional(),
    expectedUpdatedAt: dateTimeSchema.optional(),
    expectedPolicyRevision: dateTimeSchema.optional(),
    reason: z.string().trim().max(2000).optional().default(''),
  })
  .strict()
  .refine(
    value =>
      value.decision === 'approve' || value.reason.trim().length >= 5,
    {
      message: 'Từ chối hoặc phê duyệt ngoại lệ bắt buộc nhập lý do tối thiểu 5 ký tự',
      path: ['reason'],
    },
  );
export type CheckerDecisionInput = z.infer<typeof checkerDecisionSchema>;

// --- Audit, Metrics, Showcase & SSE ---

export const auditEventSchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  seq: z.number().int().min(1),
  bundleId: idSchema.nullable(),
  actorId: idSchema.nullable(),
  actorRole: z.string(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string(),
  payload: z.record(z.string(), z.unknown()),
  prevHash: z.string(),
  eventHash: z.string(),
  createdAt: dateTimeSchema,
});
export type AuditEvent = z.infer<typeof auditEventSchema>;

export const chainVerifyResultSchema = z.object({
  valid: z.boolean(),
  checkedCount: z.number().int().nonnegative(),
  brokenAtSeq: z.number().int().nullable(),
  headHash: z.string().nullable(),
});
export type ChainVerifyResult = z.infer<typeof chainVerifyResultSchema>;

export const pipelineMetricsSchema = z.object({
  totalBundles: z.number().int().nonnegative(),
  queueCounts: z.record(bundleStatusSchema, z.number().int().nonnegative()),
  autoMatchRate: z.number().min(0).max(1),
  workflowCounts: z.object({ readyToSubmit: z.number().int().nonnegative(), awaitingApproval: z.number().int().nonnegative(), needsAction: z.number().int().nonnegative() }).optional(),
  avgFieldCorrectionRate: z.number().min(0).max(1).nullable(),
  fraudAlertsCount: z.number().int().nonnegative(),
  approvedTotalVnd: vndAmountSchema,
  pipelineLogs: z.array(
    z.object({
      bundleId: idSchema,
      bundleCode: z.string(),
      computedAt: dateTimeSchema,
      overallStatus: overallMatchStatusSchema,
      steps: z.array(pipelineTraceStepSchema),
    }),
  ),
});
export type PipelineMetrics = z.infer<typeof pipelineMetricsSchema>;

export const showcaseScenarioFileSchema = z.object({
  filename: z.string(),
  mimeType: z.string(),
  docType: z.string(),
  descriptionVi: z.string(),
  downloadPath: z.string(),
});
export type ShowcaseScenarioFile = z.infer<typeof showcaseScenarioFileSchema>;

export const showcaseScenarioSchema = z.object({
  id: z.string(),
  code: z.string(),
  titleVi: z.string(),
  subtitleVi: z.string(),
  descriptionVi: z.string(),
  expectedOutcomeVi: z.string(),
  expectedStatus: bundleStatusSchema,
  highlights: z.array(z.string()),
  files: z.array(showcaseScenarioFileSchema),
});
export type ShowcaseScenario = z.infer<typeof showcaseScenarioSchema>;

export const showcaseEvaluationAccountSchema = z.object({
  role: accountRoleSchema,
  email: z.email(),
  password: z.string(),
  fullName: z.string(),
  vendorId: idSchema.nullable(),
});
export type ShowcaseEvaluationAccount = z.infer<typeof showcaseEvaluationAccountSchema>;

export const showcaseEvaluationOrgResponseSchema = z.object({
  organizationId: idSchema,
  organizationName: z.string(),
  taxCode: z.string(),
  createdAt: dateTimeSchema,
  accounts: z.array(showcaseEvaluationAccountSchema),
});
export type ShowcaseEvaluationOrgResponse = z.infer<typeof showcaseEvaluationOrgResponseSchema>;

export const reconciliationSseEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('stage'),
    bundleId: idSchema,
    stage: z.string(),
    messageVi: z.string(),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal('ocr_progress'),
    bundleId: idSchema,
    documentId: idSchema.optional(),
    filename: z.string(),
    progress: z.number().min(0).max(1),
    confidence: z.number().min(0).max(1).optional(),
  }),
  z.object({
    type: z.literal('match_completed'),
    bundleId: idSchema,
    status: bundleStatusSchema,
    overallStatus: overallMatchStatusSchema,
    riskLevel: riskLevelSchema,
  }),
  z.object({
    type: z.literal('done'),
    bundleId: idSchema,
    status: bundleStatusSchema,
  }),
  z.object({
    type: z.literal('error'),
    bundleId: idSchema,
    message: z.string(),
  }),
]);
export type ReconciliationSseEvent = z.infer<typeof reconciliationSseEventSchema>;

/** P02.1 evaluates persisted evidence. Advanced exception verification belongs to P05. */
export function getApprovalBlockers(bundle: ReconciliationBundleDetail): string[] {
  if (bundle.eligibility) return bundle.eligibility.blockers.map(reason => reason.message);
  const reasons: string[] = [];
  if (['approved', 'rejected', 'overridden', 'uploaded', 'processing'].includes(bundle.status))
    reasons.push('Hồ sơ đã kết thúc hoặc chưa xử lý xong.');
  const match = bundle.matchResult;
  if (!match) reasons.push('Chưa có kết quả đối chiếu hợp lệ.');
  if (!bundle.documents.some(d => ['invoice_xml', 'invoice_pdf', 'invoice_image'].includes(d.docType)))
    reasons.push('Thiếu chứng từ hóa đơn.');
  if (!bundle.purchaseOrder && !bundle.documents.some(d => d.docType === 'po_pdf'))
    reasons.push('Thiếu đơn đặt hàng.');
  if (!bundle.grn && !bundle.documents.some(d => d.docType === 'grn_pdf'))
    reasons.push('Thiếu phiếu nhập.');
  if (bundle.status === 'needs_review' || bundle.documents.some(d =>
    d.extractionStatus !== 'extracted' || d.boundingBoxes.some(b => b.needsReview)))
    reasons.push('Cần hoàn tất rà soát OCR bắt buộc.');
  if (bundle.status === 'fraud_flagged' || match?.fraudFindings.length)
    reasons.push('Cần xác minh cảnh báo rủi ro trước khi duyệt.');
  if (match && (!['matched', 'tolerance_pass'].includes(match.overallStatus) ||
    !match.threeWaySummary.withinTolerance || match.discrepancies.some(d => !d.withinTolerance)))
    reasons.push('Sai lệch cần xử lý hoặc căn cứ ngoại lệ chưa được xác minh.');
  if (bundle.clarifications.some(t => t.status !== 'resolved'))
    reasons.push('Còn yêu cầu giải trình chưa hoàn tất.');
  return reasons;
}

export function getApprovalMethod(bundle: Pick<ReconciliationBundleSummary, 'proposedBy'>, actorId: string) {
  return !bundle.proposedBy ? 'direct' : bundle.proposedBy === actorId ? 'self' : 'standard';
}
