import type {
  ExpenseMatchStatus,
  ExpenseMismatchReason,
  ExpenseStatus,
  ExtractionJobStatus,
  FraudFlag,
  NotificationEmailStatus,
  NotificationType,
  OjtExtractedFields,
} from '@verune/contracts';
import type {
  ExpenseEntity,
  ExpenseInvoiceEntity,
  ExtractionJobEntity,
  NotificationEntity,
} from '../domain/expenses';

export interface ExpensesPrincipal {
  id: string;
  email: string;
  fullName: string;
  role: 'admin' | 'accountant' | 'vendor';
  organizationId: string;
  organizationName: string;
  vendorId: string | null;
}

export interface VendorSummary {
  id: string;
  name: string;
  taxCode: string;
  email: string;
}

export interface RecipientInfo {
  id: string;
  email: string;
  fullName: string;
  role: 'admin' | 'accountant' | 'vendor';
  vendorId: string | null;
}

export interface ExpensesRepository {
  getOrganizationTaxCode(organizationId: string): Promise<string>;
  getVendor(organizationId: string, vendorId: string): Promise<VendorSummary | undefined>;
  listVendors(organizationId: string): Promise<VendorSummary[]>;
  listWatchlistTaxCodes(organizationId: string): Promise<string[]>;
  listExistingHashesAndKeys(
    organizationId: string,
    excludeInvoiceId?: string,
  ): Promise<{ hashes: string[]; invoiceKeys: string[] }>;
  listRecipientsByVendor(organizationId: string, vendorId: string): Promise<RecipientInfo[]>;
  listStaffRecipients(organizationId: string): Promise<RecipientInfo[]>;

  createExpense(input: {
    organizationId: string;
    vendorId: string;
    code: string;
    title: string;
    description: string;
    currency: string;
    expectedSubtotalVnd: number;
    expectedVatVnd: number;
    expectedTotalVnd: number;
    dueDate: string | null;
    createdBy: string;
  }): Promise<ExpenseEntity>;
  listExpenses(organizationId: string, filter?: { vendorId?: string; status?: ExpenseStatus }): Promise<ExpenseEntity[]>;
  getExpense(organizationId: string, expenseId: string): Promise<ExpenseEntity | undefined>;
  updateExpense(
    organizationId: string,
    expenseId: string,
    patch: Partial<{
      title: string;
      description: string;
      expectedSubtotalVnd: number;
      expectedVatVnd: number;
      expectedTotalVnd: number;
      dueDate: string | null;
      status: ExpenseStatus;
      activeInvoiceId: string | null;
      proposedBy: string | null;
      proposedAt: Date | null;
      decidedBy: string | null;
      decisionReason: string | null;
      decidedAt: Date | null;
    }>,
  ): Promise<ExpenseEntity | undefined>;

  createInvoiceVersion(input: {
    organizationId: string;
    expenseId: string;
    filename: string;
    mimeType: string;
    byteSize: number;
    sha256: string;
    storageKey: string;
    storageBackend: 's3' | 'local';
    submittedBy: string;
  }): Promise<ExpenseInvoiceEntity>;
  listInvoices(organizationId: string, expenseId: string): Promise<ExpenseInvoiceEntity[]>;
  getInvoice(organizationId: string, expenseId: string, invoiceId: string): Promise<ExpenseInvoiceEntity | undefined>;
  updateInvoice(
    organizationId: string,
    invoiceId: string,
    patch: Partial<{
      extractedFields: OjtExtractedFields | null;
      editedFields: Partial<OjtExtractedFields> | null;
      matchStatus: ExpenseMatchStatus;
      mismatchReasons: ExpenseMismatchReason[];
      fraudFindings: FraudFlag[];
      extractionProvider: string | null;
    }>,
  ): Promise<ExpenseInvoiceEntity | undefined>;

  createJob(input: {
    organizationId: string;
    expenseId: string;
    invoiceId: string;
    maxAttempts?: number;
  }): Promise<ExtractionJobEntity>;
  listJobs(organizationId: string, expenseId: string): Promise<ExtractionJobEntity[]>;
  getJob(organizationId: string, expenseId: string, jobId: string): Promise<ExtractionJobEntity | undefined>;
  updateJob(
    organizationId: string,
    jobId: string,
    patch: Partial<{
      queueJobId: string | null;
      status: ExtractionJobStatus;
      attempts: number;
      lastError: string | null;
      startedAt: Date | null;
      finishedAt: Date | null;
    }>,
  ): Promise<ExtractionJobEntity | undefined>;

  createNotification(input: {
    organizationId: string;
    recipientUserId: string;
    type: NotificationType;
    title: string;
    body: string;
    linkPath: string;
    metadata?: Record<string, unknown>;
    emailStatus?: NotificationEmailStatus;
    emailError?: string | null;
  }): Promise<NotificationEntity>;
  updateNotificationEmailStatus(
    notificationId: string,
    emailStatus: NotificationEmailStatus,
    emailError?: string | null,
  ): Promise<void>;
  listNotifications(organizationId: string, recipientUserId: string, limit?: number): Promise<NotificationEntity[]>;
  countUnreadNotifications(organizationId: string, recipientUserId: string): Promise<number>;
  markNotificationRead(organizationId: string, recipientUserId: string, notificationId: string): Promise<boolean>;
  markAllNotificationsRead(organizationId: string, recipientUserId: string): Promise<number>;
}

export const EXPENSES_REPOSITORY = Symbol('EXPENSES_REPOSITORY');

export interface ExpenseExtractResult {
  fields: OjtExtractedFields;
  provider: string;
  hasDigitalSignature: boolean | null;
}

export interface ExpenseMatchResult {
  matchStatus: 'matched' | 'mismatch';
  mismatchReasons: ExpenseMismatchReason[];
  fraudFindings: FraudFlag[];
  withinTolerance: boolean;
  deltaTotalVnd: number;
}

export interface ExpenseAgentPort {
  extract(input: {
    filename: string;
    mimeType: string;
    docType: 'invoice_xml' | 'invoice_pdf' | 'invoice_image';
    content: Buffer;
  }): Promise<ExpenseExtractResult>;
  match(input: {
    expected: {
      code: string;
      expectedSubtotalVnd: number;
      expectedVatVnd: number;
      expectedTotalVnd: number;
      vendorTaxCode: string;
      buyerTaxCode: string;
      currency: string;
    };
    extracted: OjtExtractedFields;
    tolerancePct?: number;
    toleranceVnd?: number;
    runFraudShield: boolean;
    sha256?: string;
    existingDocHashes?: string[];
    existingInvoiceKeys?: string[];
    hasDigitalSignature?: boolean | null;
    watchlistTaxCodes?: string[];
  }): Promise<ExpenseMatchResult>;
}

export const EXPENSE_AGENT = Symbol('EXPENSE_AGENT');

export interface PresignPutResult {
  uploadUrl: string;
  storageBackend: 's3' | 'local';
  expiresInSec: number;
  method: 'PUT';
}

export interface ExpensePresignPort {
  presignPut(input: { storageKey: string; mimeType: string; expiresSec?: number }): PresignPutResult | null;
}

export const EXPENSE_PRESIGN = Symbol('EXPENSE_PRESIGN');

export interface ExtractionQueuePort {
  enqueue(payload: {
    organizationId: string;
    expenseId: string;
    invoiceId: string;
    jobId: string;
  }): Promise<string>;
}

export const EXTRACTION_QUEUE = Symbol('EXTRACTION_QUEUE');

export interface MailerPort {
  send(input: { to: string; subject: string; text: string }): Promise<{
    status: 'sent' | 'failed' | 'skipped';
    error?: string;
  }>;
}

export const EXPENSE_MAILER = Symbol('EXPENSE_MAILER');

export interface NotificationEventsPort {
  publish(userId: string, notification: NotificationEntity): void;
  subscribe(userId: string, listener: (notification: NotificationEntity) => void): () => void;
}

export const NOTIFICATION_EVENTS = Symbol('NOTIFICATION_EVENTS');

export interface AuditHookPort {
  appendExpenseAudit(input: {
    organizationId: string;
    actorId: string;
    actorRole: string;
    action: string;
    expenseId: string;
    payload: Record<string, unknown>;
  }): Promise<void>;
}

export const EXPENSE_AUDIT_HOOK = Symbol('EXPENSE_AUDIT_HOOK');

export interface FeatureFlagsPort {
  getEnvMode(): 'core' | 'full';
  readOverrides(organizationId: string): Promise<Record<string, boolean>>;
  updateOverrides(organizationId: string, overrides: Record<string, boolean>): Promise<Record<string, boolean>>;
}

export const FEATURE_FLAGS_PORT = Symbol('FEATURE_FLAGS_PORT');
