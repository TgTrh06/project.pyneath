import { z } from 'zod';
import { accountRoleSchema, taxCodeSchema } from './identity';
import { dateTimeSchema, idSchema, vndAmountSchema } from './shared';

export const fraudCodeSchema = z.enum([
  'DUPLICATE_INVOICE',
  'MST_CHECKSUM_INVALID',
  'MST_WATCHLIST_HIT',
  'VAT_FORMULA_MISMATCH',
  'MISSING_DIGITAL_SIGNATURE',
]);
export type FraudCode = z.infer<typeof fraudCodeSchema>;

export const fraudSeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);
export type FraudSeverity = z.infer<typeof fraudSeveritySchema>;

export const fraudFlagSchema = z.object({
  code: fraudCodeSchema,
  severity: fraudSeveritySchema,
  titleVi: z.string(),
  detailVi: z.string(),
  evidence: z.record(z.string(), z.unknown()).default({}),
});
export type FraudFlag = z.infer<typeof fraudFlagSchema>;

export const vendorSchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  code: z.string(),
  name: z.string(),
  taxCode: z.string(),
  email: z.string(),
  status: z.enum(['active', 'inactive']),
  createdAt: dateTimeSchema,
});
export type VendorRecord = z.infer<typeof vendorSchema>;

export const createVendorSchema = z.object({
  code: z.string().trim().min(2).max(40).optional(),
  name: z.string().trim().min(2).max(200),
  taxCode: taxCodeSchema,
  email: z.string().trim().toLowerCase().max(320).pipe(z.email()),
});
export type CreateVendorInput = z.infer<typeof createVendorSchema>;

export const updateVendorSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  taxCode: taxCodeSchema.optional(),
  email: z.string().trim().toLowerCase().max(320).pipe(z.email()).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});
export type UpdateVendorInput = z.infer<typeof updateVendorSchema>;

export const watchlistEntrySchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  taxCode: z.string(),
  companyName: z.string(),
  riskLevel: z.enum(['medium', 'high', 'critical']),
  reason: z.string(),
  createdAt: dateTimeSchema,
});
export type WatchlistEntry = z.infer<typeof watchlistEntrySchema>;

export const createWatchlistSchema = z.object({
  taxCode: taxCodeSchema,
  companyName: z.string().trim().max(200).default(''),
  riskLevel: z.enum(['medium', 'high', 'critical']).default('high'),
  reason: z.string().trim().min(3).max(500),
});
export type CreateWatchlistInput = z.infer<typeof createWatchlistSchema>;

export const auditEventSchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  seq: z.number().int().positive(),
  actorId: idSchema.nullable(),
  actorRole: z.string(),
  actorName: z.string().nullable().optional(),
  actorEmail: z.string().nullable().optional(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string(),
  payload: z.record(z.string(), z.unknown()).default({}),
  prevHash: z.string(),
  eventHash: z.string(),
  createdAt: dateTimeSchema,
});
export type AuditEventRecord = z.infer<typeof auditEventSchema>;

export const chainVerifyResultSchema = z.object({
  valid: z.boolean(),
  checkedCount: z.number().int().nonnegative(),
  brokenAtSeq: z.number().int().nullable(),
  headHash: z.string().nullable(),
});
export type ChainVerifyResult = z.infer<typeof chainVerifyResultSchema>;

export const expenseStatusSchema = z.enum([
  'assigned',
  'processing',
  'matched',
  'mismatch',
  'proposed',
  'approved',
  'rejected',
  'failed',
  'cancelled',
]);
export type ExpenseStatus = z.infer<typeof expenseStatusSchema>;

export const expenseMatchStatusSchema = z.enum(['pending', 'matched', 'mismatch']);
export type ExpenseMatchStatus = z.infer<typeof expenseMatchStatusSchema>;

export const extractionJobStatusSchema = z.enum([
  'queued',
  'processing',
  'retrying',
  'completed',
  'failed',
]);
export type ExtractionJobStatus = z.infer<typeof extractionJobStatusSchema>;

export const notificationTypeSchema = z.enum([
  'EXPENSE_ASSIGNED',
  'INVOICE_UPLOADED',
  'EXTRACTION_COMPLETED',
  'EXTRACTION_FAILED',
  'EXPENSE_PROPOSED',
  'EXPENSE_DECIDED',
  'REUPLOAD_REQUESTED',
  'EXPENSE_REOPENED',
  'COMMENT_ADDED',
  'PASSWORD_RESET_REQUESTED',
]);
export type NotificationType = z.infer<typeof notificationTypeSchema>;

export const notificationEmailStatusSchema = z.enum(['pending', 'sent', 'failed', 'skipped']);
export type NotificationEmailStatus = z.infer<typeof notificationEmailStatusSchema>;

export const invoiceLineItemSchema = z.object({
  lineNo: z.number().int().positive(),
  sku: z.string().default(''),
  description: z.string(),
  unit: z.string().default('cái'),
  quantity: z.number(),
  unitPriceVnd: z.number().int(),
  vatRate: z.number().min(0).max(100).default(10),
  vatAmountVnd: z.number().int().default(0),
  lineTotalVnd: z.number().int(),
  confidence: z.number().min(0).max(1).default(1),
});
export type InvoiceLineItem = z.infer<typeof invoiceLineItemSchema>;

export const invoiceSignatureDetailsSchema = z.object({
  sellerSigned: z.boolean().default(false),
  cqtSigned: z.boolean().default(false),
  signatureValid: z.boolean().default(false),
  subject: z.string().default(''),
  digestVerified: z.boolean().nullable().optional(),
});
export type InvoiceSignatureDetails = z.infer<typeof invoiceSignatureDetailsSchema>;

export const invoiceOverrideRecordSchema = z.object({
  at: dateTimeSchema,
  actorId: idSchema.nullable(),
  actorRole: z.string(),
  reason: z.string().default(''),
  changes: z.record(z.string(), z.object({ before: z.unknown(), after: z.unknown() })),
});
export type InvoiceOverrideRecord = z.infer<typeof invoiceOverrideRecordSchema>;

export const expenseCommentSchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  expenseId: idSchema,
  authorId: idSchema.nullable(),
  authorName: z.string(),
  authorRole: z.string(),
  body: z.string(),
  createdAt: dateTimeSchema,
});
export type ExpenseCommentRecord = z.infer<typeof expenseCommentSchema>;

export const invoiceExtractedFieldsSchema = z.object({
  invoiceNumber: z.string().trim().max(64).default(''),
  invoiceSeries: z.string().trim().max(32).default(''),
  issueDate: z.string().trim().max(32).default(''),
  sellerTaxCode: z.string().trim().max(32).default(''),
  buyerTaxCode: z.string().trim().max(32).default(''),
  subtotalVnd: vndAmountSchema.default(0),
  vatAmountVnd: vndAmountSchema.default(0),
  totalVnd: vndAmountSchema.default(0),
});
export type InvoiceExtractedFields = z.infer<typeof invoiceExtractedFieldsSchema>;

export const expenseMismatchReasonSchema = z.object({
  code: z.string(),
  field: z.string(),
  expected: z.union([z.string(), z.number(), z.null()]).optional(),
  actual: z.union([z.string(), z.number(), z.null()]).optional(),
  deltaVnd: z.number().int().optional(),
  messageVi: z.string(),
});
export type ExpenseMismatchReason = z.infer<typeof expenseMismatchReasonSchema>;

export const expenseSchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  vendorId: idSchema,
  vendorName: z.string().optional(),
  vendorTaxCode: z.string().optional(),
  code: z.string(),
  title: z.string(),
  description: z.string(),
  currency: z.string(),
  expectedSubtotalVnd: vndAmountSchema,
  expectedVatVnd: vndAmountSchema,
  expectedTotalVnd: vndAmountSchema,
  vatRatePct: z.number().min(0).max(100).nullable().optional(),
  dueDate: z.string().nullable(),
  status: expenseStatusSchema,
  activeInvoiceId: idSchema.nullable(),
  createdBy: idSchema.nullable(),
  proposedBy: idSchema.nullable(),
  proposedAt: dateTimeSchema.nullable(),
  proposalNote: z.string().nullable().optional(),
  decidedBy: idSchema.nullable(),
  decisionReason: z.string().nullable(),
  decidedAt: dateTimeSchema.nullable(),
  reopenedAt: dateTimeSchema.nullable().optional(),
  reopenedReason: z.string().nullable().optional(),
  cancelledAt: dateTimeSchema.nullable().optional(),
  cancelledReason: z.string().nullable().optional(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
});
export type ExpenseRecord = z.infer<typeof expenseSchema>;

export const expenseInvoiceSchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  expenseId: idSchema,
  version: z.number().int().positive(),
  isActive: z.boolean(),
  filename: z.string(),
  mimeType: z.string(),
  byteSize: z.number().int().nonnegative(),
  sha256: z.string(),
  storageKey: z.string(),
  storageBackend: z.enum(['s3', 'local']),
  extractedFields: invoiceExtractedFieldsSchema.nullable(),
  editedFields: invoiceExtractedFieldsSchema.partial().nullable(),
  templateCode: z.string().nullable().optional(),
  taxAuthorityCode: z.string().nullable().optional(),
  sellerBankAccount: z.string().nullable().optional(),
  sellerBankName: z.string().nullable().optional(),
  hasDigitalSignature: z.boolean().nullable().optional(),
  signatureValid: z.boolean().nullable().optional(),
  signatureDetails: invoiceSignatureDetailsSchema.nullable().optional(),
  lineItems: z.array(invoiceLineItemSchema).default([]),
  fieldConfidences: z.record(z.string(), z.number().min(0).max(1)).default({}),
  overrideHistory: z.array(invoiceOverrideRecordSchema).default([]),
  matchStatus: expenseMatchStatusSchema,
  mismatchReasons: z.array(expenseMismatchReasonSchema),
  fraudFindings: z.array(fraudFlagSchema),
  extractionProvider: z.string().nullable(),
  submittedBy: idSchema.nullable(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
});
export type ExpenseInvoiceRecord = z.infer<typeof expenseInvoiceSchema>;

export const extractionJobSchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  expenseId: idSchema,
  invoiceId: idSchema,
  queueJobId: z.string().nullable(),
  status: extractionJobStatusSchema,
  attempts: z.number().int().nonnegative(),
  maxAttempts: z.number().int().positive(),
  lastError: z.string().nullable(),
  startedAt: dateTimeSchema.nullable(),
  finishedAt: dateTimeSchema.nullable(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
});
export type ExtractionJobRecord = z.infer<typeof extractionJobSchema>;

export const notificationSchema = z.object({
  id: idSchema,
  organizationId: idSchema,
  recipientUserId: idSchema,
  type: notificationTypeSchema,
  title: z.string(),
  body: z.string(),
  linkPath: z.string(),
  metadata: z.record(z.string(), z.unknown()).default({}),
  readAt: dateTimeSchema.nullable(),
  emailStatus: notificationEmailStatusSchema,
  emailError: z.string().nullable(),
  createdAt: dateTimeSchema,
});
export type NotificationRecord = z.infer<typeof notificationSchema>;

export const createExpenseSchema = z.object({
  vendorId: idSchema,
  code: z.string().trim().min(2).max(64).optional(),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).default(''),
  currency: z.string().trim().min(3).max(8).default('VND'),
  expectedSubtotalVnd: vndAmountSchema.nonnegative(),
  expectedVatVnd: vndAmountSchema.nonnegative().default(0),
  expectedTotalVnd: vndAmountSchema.nonnegative().optional(),
  vatRatePct: z.number().min(0).max(100).nullable().optional(),
  dueDate: z.string().trim().max(32).nullable().optional(),
});
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;

export const updateExpenseSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  expectedSubtotalVnd: vndAmountSchema.nonnegative().optional(),
  expectedVatVnd: vndAmountSchema.nonnegative().optional(),
  expectedTotalVnd: vndAmountSchema.nonnegative().optional(),
  vatRatePct: z.number().min(0).max(100).nullable().optional(),
  dueDate: z.string().trim().max(32).nullable().optional(),
});
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;

export const presignExpenseUploadSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(3).max(128),
  byteSize: z.number().int().positive().max(25 * 1024 * 1024),
});
export type PresignExpenseUploadInput = z.infer<typeof presignExpenseUploadSchema>;

export const confirmExpenseUploadSchema = z.object({
  storageKey: z.string().trim().min(3).max(512),
  filename: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(3).max(128),
  byteSize: z.number().int().positive().max(25 * 1024 * 1024),
  sha256: z.string().trim().max(128).optional(),
});
export type ConfirmExpenseUploadInput = z.infer<typeof confirmExpenseUploadSchema>;

export const editExpenseInvoiceFieldsSchema = invoiceExtractedFieldsSchema.partial().extend({
  overrideReason: z.string().trim().max(500).optional(),
});
export type EditExpenseInvoiceFieldsInput = z.infer<typeof editExpenseInvoiceFieldsSchema>;

export const proposeExpenseSchema = z.object({
  note: z.string().trim().max(1000).optional(),
});
export type ProposeExpenseInput = z.infer<typeof proposeExpenseSchema>;

export const requestReuploadSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});
export type RequestReuploadInput = z.infer<typeof requestReuploadSchema>;

export const reopenExpenseSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});
export type ReopenExpenseInput = z.infer<typeof reopenExpenseSchema>;

export const cancelExpenseSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});
export type CancelExpenseInput = z.infer<typeof cancelExpenseSchema>;

export const createExpenseCommentSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});
export type CreateExpenseCommentInput = z.infer<typeof createExpenseCommentSchema>;

export const expenseDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reason: z.string().trim().max(1000).default(''),
});
export type ExpenseDecisionInput = z.infer<typeof expenseDecisionSchema>;

export const expenseDetailResponseSchema = z.object({
  expense: expenseSchema,
  activeInvoice: expenseInvoiceSchema.nullable(),
  invoices: z.array(expenseInvoiceSchema),
  jobs: z.array(extractionJobSchema),
  comments: z.array(expenseCommentSchema).default([]),
});
export type ExpenseDetailResponse = z.infer<typeof expenseDetailResponseSchema>;

export const dashboardActivityDaySchema = z.object({
  date: z.string(),
  count: z.number().int().nonnegative(),
});
export type DashboardActivityDay = z.infer<typeof dashboardActivityDaySchema>;

export const dashboardPipelineStageSchema = z.object({
  key: z.enum(['assigned', 'processing', 'attention', 'review', 'approved']),
  label: z.string(),
  filterStatus: expenseStatusSchema,
  count: z.number().int().nonnegative(),
  totalVnd: vndAmountSchema,
});
export type DashboardPipelineStage = z.infer<typeof dashboardPipelineStageSchema>;

export const dashboardTopVendorSchema = z.object({
  vendorId: idSchema,
  vendorName: z.string(),
  vendorTaxCode: z.string(),
  expenseCount: z.number().int().nonnegative(),
  approvedCount: z.number().int().nonnegative(),
  totalVnd: vndAmountSchema,
  approvedVnd: vndAmountSchema.default(0),
  outstandingVnd: vndAmountSchema.default(0),
});
export type DashboardTopVendor = z.infer<typeof dashboardTopVendorSchema>;

export const dashboardSummarySchema = z.object({
  totalExpenses: z.number().int().nonnegative(),
  pendingReview: z.number().int().nonnegative(),
  approvedCount: z.number().int().nonnegative(),
  matchedRatePct: z.number().min(0).max(100),
  fraudAlertCount: z.number().int().nonnegative(),
  totalExpectedVnd: vndAmountSchema,
  approvedTotalVnd: vndAmountSchema.default(0),
  pendingTotalVnd: vndAmountSchema.default(0),
  pendingReviewTotalVnd: vndAmountSchema.default(0),
  approvedVatVnd: vndAmountSchema.default(0),
  expectedVatTotalVnd: vndAmountSchema.default(0),
  fraudBlockedTotalVnd: vndAmountSchema.default(0),
  statusCounts: z.record(z.string(), z.number().int().nonnegative()),
  activityDays: z.array(dashboardActivityDaySchema),
  pipelineStages: z.array(dashboardPipelineStageSchema).default([]),
  topVendors: z.array(dashboardTopVendorSchema).default([]),
  actionableExpenses: z.array(expenseSchema),
  awaitingInvoiceExpenses: z.array(expenseSchema).default([]),
});
export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;

export const demoSampleDescriptorSchema = z.object({
  id: z.string(),
  titleVi: z.string(),
  subtitleVi: z.string(),
  category: z.enum(['clean', 'mismatch', 'fraud']),
  filename: z.string(),
  mimeType: z.string(),
  expectedSubtotalVnd: vndAmountSchema,
  expectedVatVnd: vndAmountSchema,
  expectedTotalVnd: vndAmountSchema,
  vendorTaxCode: z.string(),
  buyerTaxCode: z.string(),
});
export type DemoSampleDescriptor = z.infer<typeof demoSampleDescriptorSchema>;

export const demoAccountDescriptorSchema = z.object({
  role: accountRoleSchema,
  labelVi: z.string(),
  email: z.email(),
  password: z.string(),
});
export type DemoAccountDescriptor = z.infer<typeof demoAccountDescriptorSchema>;

export const demoEvaluateResponseSchema = z.object({
  sample: demoSampleDescriptorSchema,
  extractionProvider: z.string(),
  extractedFields: invoiceExtractedFieldsSchema,
  templateCode: z.string().nullable().optional(),
  taxAuthorityCode: z.string().nullable().optional(),
  hasDigitalSignature: z.boolean().nullable().optional(),
  signatureValid: z.boolean().nullable().optional(),
  signatureDetails: invoiceSignatureDetailsSchema.nullable().optional(),
  lineItems: z.array(invoiceLineItemSchema).default([]),
  fieldConfidences: z.record(z.string(), z.number().min(0).max(1)).default({}),
  matchStatus: z.enum(['matched', 'mismatch']),
  mismatchReasons: z.array(expenseMismatchReasonSchema),
  fraudFindings: z.array(fraudFlagSchema),
  withinTolerance: z.boolean(),
  deltaTotalVnd: z.number().int(),
});
export type DemoEvaluateResponse = z.infer<typeof demoEvaluateResponseSchema>;

export const demoSandboxResponseSchema = z.object({
  organizationId: idSchema,
  organizationName: z.string(),
  taxCode: z.string(),
  accounts: z.array(demoAccountDescriptorSchema),
  seededVendorsCount: z.number().int().nonnegative(),
  seededExpensesCount: z.number().int().nonnegative(),
});
export type DemoSandboxResponse = z.infer<typeof demoSandboxResponseSchema>;

export const sidebarCountsResponseSchema = z.object({
  reviewQueueCount: z.number().int().nonnegative(),
  fraudAlertCount: z.number().int().nonnegative(),
  vendorActionCount: z.number().int().nonnegative(),
  unreadNotifications: z.number().int().nonnegative(),
});
export type SidebarCountsResponse = z.infer<typeof sidebarCountsResponseSchema>;

export const fraudAlertItemSchema = z.object({
  invoiceId: idSchema,
  expenseId: idSchema,
  expenseCode: z.string(),
  expenseTitle: z.string(),
  expenseStatus: expenseStatusSchema,
  vendorId: idSchema,
  vendorName: z.string(),
  vendorTaxCode: z.string(),
  filename: z.string(),
  version: z.number().int().positive(),
  matchStatus: expenseMatchStatusSchema,
  expectedTotalVnd: vndAmountSchema,
  updatedAt: dateTimeSchema,
  highestSeverity: fraudSeveritySchema,
  findings: z.array(fraudFlagSchema),
});
export type FraudAlertItem = z.infer<typeof fraudAlertItemSchema>;

export const fraudAlertsResponseSchema = z.object({
  items: z.array(fraudAlertItemSchema),
  counts: z.object({
    total: z.number().int().nonnegative(),
    critical: z.number().int().nonnegative(),
    high: z.number().int().nonnegative(),
    medium: z.number().int().nonnegative(),
    low: z.number().int().nonnegative(),
  }),
});
export type FraudAlertsResponse = z.infer<typeof fraudAlertsResponseSchema>;

export const reportVendorBreakdownSchema = z.object({
  vendorId: idSchema,
  vendorName: z.string(),
  vendorTaxCode: z.string(),
  expenseCount: z.number().int().nonnegative(),
  approvedCount: z.number().int().nonnegative(),
  totalSubtotalVnd: vndAmountSchema,
  totalVatVnd: vndAmountSchema,
  totalVnd: vndAmountSchema,
  fraudCount: z.number().int().nonnegative(),
});
export type ReportVendorBreakdown = z.infer<typeof reportVendorBreakdownSchema>;

export const vatEligibilitySchema = z.enum(['deductible', 'pending', 'ineligible']);
export type VatEligibility = z.infer<typeof vatEligibilitySchema>;

export const reportVatEntrySchema = z.object({
  expenseId: idSchema,
  expenseCode: z.string(),
  expenseTitle: z.string(),
  expenseStatus: expenseStatusSchema,
  vendorCode: z.string().optional(),
  vendorName: z.string(),
  vendorTaxCode: z.string(),
  invoiceNumber: z.string(),
  invoiceSeries: z.string(),
  issueDate: z.string(),
  dueDate: z.string().nullable().optional(),
  vatRatePct: z.number().min(0).max(100).nullable().optional(),
  subtotalVnd: vndAmountSchema,
  vatAmountVnd: vndAmountSchema,
  totalVnd: vndAmountSchema,
  matchStatus: expenseMatchStatusSchema,
  fraudCount: z.number().int().nonnegative(),
  vatEligibility: vatEligibilitySchema.default('pending'),
});
export type ReportVatEntry = z.infer<typeof reportVatEntrySchema>;

export const reportAgingBucketSchema = z.object({
  key: z.enum(['current', 'overdue_1_30', 'overdue_31_60', 'overdue_60_plus']),
  count: z.number().int().nonnegative(),
  totalVnd: vndAmountSchema,
});
export type ReportAgingBucket = z.infer<typeof reportAgingBucketSchema>;

export const reportCashflowBucketSchema = z.object({
  key: z.enum(['overdue', 'next_7d', 'next_14d', 'next_30d', 'later', 'no_due_date']),
  labelVi: z.string(),
  labelEn: z.string(),
  count: z.number().int().nonnegative(),
  totalVnd: vndAmountSchema,
});
export type ReportCashflowBucket = z.infer<typeof reportCashflowBucketSchema>;

export const reportsSummaryResponseSchema = z.object({
  period: z.object({
    from: z.string().nullable(),
    to: z.string().nullable(),
  }),
  totals: z.object({
    expenseCount: z.number().int().nonnegative(),
    approvedCount: z.number().int().nonnegative(),
    pendingCount: z.number().int().nonnegative(),
    matchedRatePct: z.number().min(0).max(100),
    fraudCount: z.number().int().nonnegative(),
    subtotalVnd: vndAmountSchema,
    vatVnd: vndAmountSchema,
    totalVnd: vndAmountSchema,
    deductibleCount: z.number().int().nonnegative().default(0),
    deductibleSubtotalVnd: vndAmountSchema.default(0),
    deductibleVatVnd: vndAmountSchema.default(0),
    deductibleTotalVnd: vndAmountSchema.default(0),
    pendingVatVnd: vndAmountSchema.default(0),
    ineligibleVatVnd: vndAmountSchema.default(0),
  }),
  byVendor: z.array(reportVendorBreakdownSchema),
  vatRegister: z.array(reportVatEntrySchema),
  apAging: z.array(reportAgingBucketSchema).default([]),
  cashflowForecast: z.array(reportCashflowBucketSchema).default([]),
});
export type ReportsSummaryResponse = z.infer<typeof reportsSummaryResponseSchema>;

export const batchExpenseActionSchema = z.object({
  expenseIds: z.array(idSchema).min(1).max(50),
  note: z.string().trim().max(500).optional(),
  reason: z.string().trim().max(500).optional(),
});
export type BatchExpenseActionInput = z.infer<typeof batchExpenseActionSchema>;

export const batchExpenseActionResultSchema = z.object({
  succeededIds: z.array(idSchema),
  failed: z.array(
    z.object({
      expenseId: idSchema,
      code: z.string(),
      reason: z.string(),
    }),
  ),
});
export type BatchExpenseActionResult = z.infer<typeof batchExpenseActionResultSchema>;

export const vendorInvoiceHistoryItemSchema = z.object({
  invoiceId: idSchema,
  expenseId: idSchema,
  expenseCode: z.string(),
  expenseTitle: z.string(),
  expenseStatus: expenseStatusSchema,
  decisionReason: z.string().nullable(),
  dueDate: z.string().nullable(),
  version: z.number().int().positive(),
  isActive: z.boolean(),
  filename: z.string(),
  matchStatus: expenseMatchStatusSchema,
  mismatchCount: z.number().int().nonnegative(),
  fraudCount: z.number().int().nonnegative(),
  expectedTotalVnd: vndAmountSchema,
  extractedTotalVnd: vndAmountSchema.nullable(),
  createdAt: dateTimeSchema,
});
export type VendorInvoiceHistoryItem = z.infer<typeof vendorInvoiceHistoryItemSchema>;

export const vendorPortalResponseSchema = z.object({
  vendor: vendorSchema.nullable(),
  kpis: z.object({
    totalAssigned: z.number().int().nonnegative(),
    urgentActionCount: z.number().int().nonnegative(),
    processingCount: z.number().int().nonnegative(),
    approvedCount: z.number().int().nonnegative(),
    approvedTotalVnd: vndAmountSchema,
    pendingTotalVnd: vndAmountSchema,
    firstPassRatePct: z.number().min(0).max(100),
  }),
  urgentExpenses: z.array(expenseSchema),
  invoiceHistory: z.array(vendorInvoiceHistoryItemSchema),
});
export type VendorPortalResponse = z.infer<typeof vendorPortalResponseSchema>;

export const invoicePrecheckResponseSchema = z.object({
  filename: z.string(),
  extractionProvider: z.string(),
  hasDigitalSignature: z.boolean().nullable(),
  signatureValid: z.boolean().nullable().optional(),
  signatureDetails: invoiceSignatureDetailsSchema.nullable().optional(),
  templateCode: z.string().nullable().optional(),
  taxAuthorityCode: z.string().nullable().optional(),
  lineItems: z.array(invoiceLineItemSchema).default([]),
  fieldConfidences: z.record(z.string(), z.number().min(0).max(1)).default({}),
  extractedFields: invoiceExtractedFieldsSchema,
  matchStatus: z.enum(['matched', 'mismatch']),
  mismatchReasons: z.array(expenseMismatchReasonSchema),
  fraudFindings: z.array(fraudFlagSchema),
  withinTolerance: z.boolean(),
  deltaTotalVnd: z.number().int(),
});
export type InvoicePrecheckResponse = z.infer<typeof invoicePrecheckResponseSchema>;

export const parseExpenseDraftResponseSchema = z.object({
  filename: z.string(),
  extractionProvider: z.string(),
  suggestedTitle: z.string(),
  suggestedVatRatePct: z.number().min(0).max(100).nullable(),
  matchedVendorId: idSchema.nullable(),
  matchedVendorName: z.string().nullable(),
  templateCode: z.string().nullable().optional(),
  taxAuthorityCode: z.string().nullable().optional(),
  hasDigitalSignature: z.boolean().nullable(),
  signatureValid: z.boolean().nullable().optional(),
  signatureDetails: invoiceSignatureDetailsSchema.nullable().optional(),
  lineItems: z.array(invoiceLineItemSchema).default([]),
  fieldConfidences: z.record(z.string(), z.number().min(0).max(1)).default({}),
  extractedFields: invoiceExtractedFieldsSchema,
});
export type ParseExpenseDraftResponse = z.infer<typeof parseExpenseDraftResponseSchema>;
