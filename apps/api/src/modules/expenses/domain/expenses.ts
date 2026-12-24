import type {
  ExpenseInvoiceRecord,
  ExpenseMatchStatus,
  ExpenseMismatchReason,
  ExpenseRecord,
  ExpenseStatus,
  ExtractionJobRecord,
  ExtractionJobStatus,
  FraudFlag,
  NotificationEmailStatus,
  NotificationRecord,
  NotificationType,
  OjtExtractedFields,
} from '@verune/contracts';

export type {
  ExpenseInvoiceRecord,
  ExpenseMatchStatus,
  ExpenseMismatchReason,
  ExpenseRecord,
  ExpenseStatus,
  ExtractionJobRecord,
  ExtractionJobStatus,
  FraudFlag,
  NotificationEmailStatus,
  NotificationRecord,
  NotificationType,
  OjtExtractedFields,
};

export interface ExpenseEntity {
  id: string;
  organizationId: string;
  vendorId: string;
  vendorName?: string;
  vendorTaxCode?: string;
  code: string;
  title: string;
  description: string;
  currency: string;
  expectedSubtotalVnd: number;
  expectedVatVnd: number;
  expectedTotalVnd: number;
  dueDate: string | null;
  status: ExpenseStatus;
  activeInvoiceId: string | null;
  createdBy: string | null;
  proposedBy: string | null;
  proposedAt: Date | null;
  decidedBy: string | null;
  decisionReason: string | null;
  decidedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ExpenseInvoiceEntity {
  id: string;
  organizationId: string;
  expenseId: string;
  version: number;
  isActive: boolean;
  filename: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  storageKey: string;
  storageBackend: 's3' | 'local';
  extractedFields: OjtExtractedFields | null;
  editedFields: Partial<OjtExtractedFields> | null;
  matchStatus: ExpenseMatchStatus;
  mismatchReasons: ExpenseMismatchReason[];
  fraudFindings: FraudFlag[];
  extractionProvider: string | null;
  submittedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ExtractionJobEntity {
  id: string;
  organizationId: string;
  expenseId: string;
  invoiceId: string;
  queueJobId: string | null;
  status: ExtractionJobStatus;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NotificationEntity {
  id: string;
  organizationId: string;
  recipientUserId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkPath: string;
  metadata: Record<string, unknown>;
  readAt: Date | null;
  emailStatus: NotificationEmailStatus;
  emailError: string | null;
  createdAt: Date;
}

export const ALLOWED_EXPENSE_MIME_TYPES = new Set([
  'application/xml',
  'text/xml',
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

const EXTENSION_MIME_MAP: Record<string, string> = {
  '.xml': 'application/xml',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const SAFE_INLINE_DOWNLOAD_MIME_TYPES = new Set([
  'application/xml',
  'text/xml',
  'application/pdf',
  'image/jpeg',
  'image/png',
]);

export function inferAllowedExpenseMimeType(filename: string, rawMimeType?: string): string | null {
  const normalized = (rawMimeType ?? '').split(';', 1)[0].trim().toLowerCase();
  if (normalized && normalized !== 'application/octet-stream') {
    if (!ALLOWED_EXPENSE_MIME_TYPES.has(normalized)) return null;
    return normalized === 'image/jpg' ? 'image/jpeg' : normalized;
  }
  const lower = filename.trim().toLowerCase();
  const dot = lower.lastIndexOf('.');
  if (dot >= 0) {
    const ext = lower.slice(dot);
    if (ext in EXTENSION_MIME_MAP) return EXTENSION_MIME_MAP[ext];
  }
  return null;
}

export function safeDownloadMimeType(filename: string, rawMimeType?: string): { mimeType: string; inline: boolean } {
  const resolved = inferAllowedExpenseMimeType(filename, rawMimeType);
  if (resolved && SAFE_INLINE_DOWNLOAD_MIME_TYPES.has(resolved)) {
    return { mimeType: resolved, inline: true };
  }
  return { mimeType: 'application/octet-stream', inline: false };
}

export function inferExpenseDocType(filename: string, mimeType: string): 'invoice_xml' | 'invoice_pdf' | 'invoice_image' {
  const lower = filename.toLowerCase();
  const mime = mimeType.toLowerCase();
  if (lower.endsWith('.xml') || mime.includes('xml')) return 'invoice_xml';
  if (lower.endsWith('.pdf') || mime.includes('pdf')) return 'invoice_pdf';
  return 'invoice_image';
}

export function mergeExtractedFields(
  extracted: OjtExtractedFields | null,
  edited: Partial<OjtExtractedFields> | null,
): OjtExtractedFields {
  return {
    invoiceNumber: edited?.invoiceNumber ?? extracted?.invoiceNumber ?? '',
    invoiceSeries: edited?.invoiceSeries ?? extracted?.invoiceSeries ?? '',
    issueDate: edited?.issueDate ?? extracted?.issueDate ?? '',
    sellerTaxCode: edited?.sellerTaxCode ?? extracted?.sellerTaxCode ?? '',
    buyerTaxCode: edited?.buyerTaxCode ?? extracted?.buyerTaxCode ?? '',
    subtotalVnd: edited?.subtotalVnd ?? extracted?.subtotalVnd ?? 0,
    vatAmountVnd: edited?.vatAmountVnd ?? extracted?.vatAmountVnd ?? 0,
    totalVnd: edited?.totalVnd ?? extracted?.totalVnd ?? 0,
  };
}

export function toExpenseRecord(e: ExpenseEntity): ExpenseRecord {
  return {
    ...e,
    proposedAt: e.proposedAt ? e.proposedAt.toISOString() : null,
    decidedAt: e.decidedAt ? e.decidedAt.toISOString() : null,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

export function toInvoiceRecord(inv: ExpenseInvoiceEntity): ExpenseInvoiceRecord {
  return {
    ...inv,
    createdAt: inv.createdAt.toISOString(),
    updatedAt: inv.updatedAt.toISOString(),
  };
}

export function toJobRecord(job: ExtractionJobEntity): ExtractionJobRecord {
  return {
    ...job,
    startedAt: job.startedAt ? job.startedAt.toISOString() : null,
    finishedAt: job.finishedAt ? job.finishedAt.toISOString() : null,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  };
}

export function toNotificationRecord(n: NotificationEntity): NotificationRecord {
  return {
    ...n,
    readAt: n.readAt ? n.readAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
  };
}
