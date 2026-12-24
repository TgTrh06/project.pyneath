import { z } from 'zod';
import { fraudFlagSchema } from './reconciliation';
import { dateTimeSchema, idSchema, vndAmountSchema } from './shared';

export const expenseStatusSchema = z.enum([
  'assigned',
  'processing',
  'matched',
  'mismatch',
  'proposed',
  'approved',
  'rejected',
  'failed',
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
  'EXTRACTION_COMPLETED',
  'EXTRACTION_FAILED',
  'EXPENSE_DECIDED',
]);
export type NotificationType = z.infer<typeof notificationTypeSchema>;

export const notificationEmailStatusSchema = z.enum(['pending', 'sent', 'failed', 'skipped']);
export type NotificationEmailStatus = z.infer<typeof notificationEmailStatusSchema>;

export const ojtExtractedFieldsSchema = z.object({
  invoiceNumber: z.string().trim().max(64).default(''),
  invoiceSeries: z.string().trim().max(32).default(''),
  issueDate: z.string().trim().max(32).default(''),
  sellerTaxCode: z.string().trim().max(32).default(''),
  buyerTaxCode: z.string().trim().max(32).default(''),
  subtotalVnd: vndAmountSchema.nonnegative().default(0),
  vatAmountVnd: vndAmountSchema.nonnegative().default(0),
  totalVnd: vndAmountSchema.nonnegative().default(0),
});
export type OjtExtractedFields = z.infer<typeof ojtExtractedFieldsSchema>;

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
  dueDate: z.string().nullable(),
  status: expenseStatusSchema,
  activeInvoiceId: idSchema.nullable(),
  createdBy: idSchema.nullable(),
  proposedBy: idSchema.nullable(),
  proposedAt: dateTimeSchema.nullable(),
  decidedBy: idSchema.nullable(),
  decisionReason: z.string().nullable(),
  decidedAt: dateTimeSchema.nullable(),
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
  extractedFields: ojtExtractedFieldsSchema.nullable(),
  editedFields: ojtExtractedFieldsSchema.partial().nullable(),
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
  dueDate: z.string().trim().max(32).nullable().optional(),
});
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;

export const updateExpenseSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1000).optional(),
  expectedSubtotalVnd: vndAmountSchema.nonnegative().optional(),
  expectedVatVnd: vndAmountSchema.nonnegative().optional(),
  expectedTotalVnd: vndAmountSchema.nonnegative().optional(),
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

export const editExpenseInvoiceFieldsSchema = ojtExtractedFieldsSchema.partial();
export type EditExpenseInvoiceFieldsInput = z.infer<typeof editExpenseInvoiceFieldsSchema>;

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
});
export type ExpenseDetailResponse = z.infer<typeof expenseDetailResponseSchema>;
