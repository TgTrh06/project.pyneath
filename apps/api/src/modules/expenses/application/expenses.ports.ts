import type {
  ApprovalPolicy,
  DemoSampleDescriptor,
  ExpenseMatchStatus,
  ExpenseMismatchReason,
  ExpenseStatus,
  ExtractionJobStatus,
  FraudFlag,
  InvoiceExtractedFields,
  InvoiceLineItem,
  InvoiceOverrideRecord,
  InvoiceSignatureDetails,
  NotificationEmailStatus,
  NotificationType,
} from '@verune/contracts';
import type {
  AuditEventEntity,
  ExpenseCommentEntity,
  ExpenseEntity,
  ExpenseInvoiceEntity,
  ExtractionJobEntity,
  NotificationEntity,
  VendorEntity,
  WatchlistEntryEntity,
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

export interface RecipientInfo {
  id: string;
  email: string;
  fullName: string;
  role: 'admin' | 'accountant' | 'vendor';
  vendorId: string | null;
}

export interface StoredObject {
  storageKey: string;
  storageBackend: 's3' | 'local';
  sha256: string;
  byteSize: number;
}

export interface StoredObjectHead {
  exists: boolean;
  byteSize: number;
  contentType?: string;
}

export interface PresignPutResult {
  uploadUrl: string;
  storageBackend: 's3' | 'local';
  expiresInSec: number;
  method: 'PUT';
}

export interface DocumentStoragePort {
  putObject(input: {
    organizationId: string;
    scope: string;
    filename: string;
    mimeType: string;
    content: Buffer;
  }): Promise<StoredObject>;
  getObject(storageKey: string, storageBackend: 's3' | 'local'): Promise<Buffer>;
  headObject?(storageKey: string, storageBackend: 's3' | 'local'): Promise<StoredObjectHead>;
  presignPutObject(input: { storageKey: string; mimeType: string; expiresSec?: number }): PresignPutResult | null;
}

export const DOCUMENT_STORAGE = Symbol('DOCUMENT_STORAGE');

export type ExistingHashesExclude =
  | string
  | { excludeInvoiceId?: string; excludeExpenseId?: string };

export interface ExpensesRepository {
  getOrganizationTaxCode(organizationId: string): Promise<string>;
  getOrganizationApprovalPolicy?(organizationId: string): Promise<ApprovalPolicy>;
  nextSequenceCode?(organizationId: string, scope: string, prefix: string, padWidth?: number): Promise<string>;

  getVendor(organizationId: string, vendorId: string): Promise<VendorEntity | undefined>;
  listVendors(organizationId: string): Promise<VendorEntity[]>;
  createVendor(input: {
    organizationId: string;
    code: string;
    name: string;
    taxCode: string;
    email: string;
  }): Promise<VendorEntity>;
  updateVendor(
    organizationId: string,
    vendorId: string,
    patch: Partial<{ name: string; taxCode: string; email: string; status: 'active' | 'inactive' }>,
  ): Promise<VendorEntity | undefined>;

  listWatchlist(organizationId: string): Promise<WatchlistEntryEntity[]>;
  listWatchlistTaxCodes(organizationId: string): Promise<string[]>;
  createWatchlistEntry(input: {
    organizationId: string;
    taxCode: string;
    companyName: string;
    riskLevel: 'medium' | 'high' | 'critical';
    reason: string;
    createdBy: string;
  }): Promise<WatchlistEntryEntity>;
  deleteWatchlistEntry(organizationId: string, entryId: string): Promise<boolean>;

  appendAuditEvent(input: {
    organizationId: string;
    actorId: string | null;
    actorRole: string;
    action: string;
    targetType: string;
    targetId: string;
    payload: Record<string, unknown>;
  }): Promise<AuditEventEntity>;
  listAuditEvents(organizationId: string, limit?: number, offset?: number): Promise<AuditEventEntity[]>;
  countAuditEvents?(organizationId: string): Promise<number>;
  listAllAuditEventsAsc(organizationId: string): Promise<AuditEventEntity[]>;

  listExistingHashesAndKeys(
    organizationId: string,
    exclude?: ExistingHashesExclude,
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
    vatRatePct?: number | null;
    dueDate: string | null;
    createdBy: string | null;
  }): Promise<ExpenseEntity>;
  listExpenses(organizationId: string, filter?: { vendorId?: string; status?: ExpenseStatus }): Promise<ExpenseEntity[]>;
  listActiveInvoicesWithFraud(organizationId: string): Promise<ExpenseInvoiceEntity[]>;
  listAllOrgInvoices(organizationId: string): Promise<ExpenseInvoiceEntity[]>;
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
      vatRatePct: number | null;
      dueDate: string | null;
      status: ExpenseStatus;
      activeInvoiceId: string | null;
      proposedBy: string | null;
      proposedAt: Date | null;
      proposalNote: string | null;
      decidedBy: string | null;
      decisionReason: string | null;
      decidedAt: Date | null;
      reopenedAt: Date | null;
      reopenedReason: string | null;
      cancelledAt: Date | null;
      cancelledReason: string | null;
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
    submittedBy: string | null;
  }): Promise<ExpenseInvoiceEntity>;
  listInvoices(organizationId: string, expenseId: string): Promise<ExpenseInvoiceEntity[]>;
  getInvoice(organizationId: string, expenseId: string, invoiceId: string): Promise<ExpenseInvoiceEntity | undefined>;
  updateInvoice(
    organizationId: string,
    invoiceId: string,
    patch: Partial<{
      extractedFields: InvoiceExtractedFields | null;
      editedFields: Partial<InvoiceExtractedFields> | null;
      templateCode: string | null;
      taxAuthorityCode: string | null;
      sellerBankAccount: string | null;
      sellerBankName: string | null;
      hasDigitalSignature: boolean | null;
      signatureValid: boolean | null;
      signatureDetails: InvoiceSignatureDetails | null;
      lineItems: InvoiceLineItem[];
      fieldConfidences: Record<string, number>;
      overrideHistory: InvoiceOverrideRecord[];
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
      lockedUntil: Date | null;
      lockedBy: string | null;
      startedAt: Date | null;
      finishedAt: Date | null;
    }>,
  ): Promise<ExtractionJobEntity | undefined>;
  claimPendingExtractionJobs?(
    workerId: string,
    limit: number,
    leaseMs: number,
  ): Promise<ExtractionJobEntity[]>;

  listComments?(organizationId: string, expenseId: string): Promise<ExpenseCommentEntity[]>;
  createComment?(input: {
    organizationId: string;
    expenseId: string;
    authorId: string | null;
    authorName: string;
    authorRole: string;
    body: string;
  }): Promise<ExpenseCommentEntity>;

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
  fields: InvoiceExtractedFields;
  provider: string;
  hasDigitalSignature: boolean | null;
  signatureValid?: boolean | null;
  signatureDetails?: InvoiceSignatureDetails | null;
  templateCode?: string | null;
  taxAuthorityCode?: string | null;
  sellerBankAccount?: string | null;
  sellerBankName?: string | null;
  lineItems?: InvoiceLineItem[];
  fieldConfidences?: Record<string, number>;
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
    extracted: InvoiceExtractedFields;
    tolerancePct?: number;
    toleranceVnd?: number;
    runFraudShield: boolean;
    sha256?: string;
    existingDocHashes?: string[];
    existingInvoiceKeys?: string[];
    hasDigitalSignature?: boolean | null;
    watchlistTaxCodes?: string[];
  }): Promise<ExpenseMatchResult>;
  listDemoSamples(): Promise<DemoSampleDescriptor[]>;
  downloadDemoSample(sampleId: string): Promise<{ filename: string; mimeType: string; content: Buffer } | undefined>;
}

export const EXPENSE_AGENT = Symbol('EXPENSE_AGENT');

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
