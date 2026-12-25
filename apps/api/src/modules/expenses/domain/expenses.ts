import type {
  AuditEventRecord,
  ExpenseCommentRecord,
  ExpenseInvoiceRecord,
  ExpenseMatchStatus,
  ExpenseMismatchReason,
  ExpenseRecord,
  ExpenseStatus,
  ExtractionJobRecord,
  ExtractionJobStatus,
  FraudFlag,
  InvoiceExtractedFields,
  InvoiceLineItem,
  InvoiceOverrideRecord,
  InvoiceSignatureDetails,
  NotificationEmailStatus,
  NotificationRecord,
  NotificationType,
  VendorRecord,
  WatchlistEntry,
} from '@verune/contracts';

export type {
  AuditEventRecord,
  ExpenseCommentRecord,
  ExpenseInvoiceRecord,
  ExpenseMatchStatus,
  ExpenseMismatchReason,
  ExpenseRecord,
  ExpenseStatus,
  ExtractionJobRecord,
  ExtractionJobStatus,
  FraudFlag,
  InvoiceExtractedFields,
  InvoiceLineItem,
  InvoiceOverrideRecord,
  InvoiceSignatureDetails,
  NotificationEmailStatus,
  NotificationRecord,
  NotificationType,
  VendorRecord,
  WatchlistEntry,
};

export interface VendorEntity {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  taxCode: string;
  email: string;
  status: 'active' | 'inactive';
  createdAt: Date;
}

export interface WatchlistEntryEntity {
  id: string;
  organizationId: string;
  taxCode: string;
  companyName: string;
  riskLevel: 'medium' | 'high' | 'critical';
  reason: string;
  createdBy: string | null;
  createdAt: Date;
}

export interface AuditEventEntity {
  id: string;
  organizationId: string;
  seq: number;
  actorId: string | null;
  actorRole: string;
  actorName?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  payload: Record<string, unknown>;
  prevHash: string;
  eventHash: string;
  createdAt: Date;
}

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
  vatRatePct?: number | null;
  dueDate: string | null;
  status: ExpenseStatus;
  activeInvoiceId: string | null;
  createdBy: string | null;
  proposedBy: string | null;
  proposedAt: Date | null;
  proposalNote?: string | null;
  decidedBy: string | null;
  decisionReason: string | null;
  decidedAt: Date | null;
  reopenedAt?: Date | null;
  reopenedReason?: string | null;
  cancelledAt?: Date | null;
  cancelledReason?: string | null;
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
  extractedFields: InvoiceExtractedFields | null;
  editedFields: Partial<InvoiceExtractedFields> | null;
  templateCode?: string | null;
  taxAuthorityCode?: string | null;
  sellerBankAccount?: string | null;
  sellerBankName?: string | null;
  hasDigitalSignature?: boolean | null;
  signatureValid?: boolean | null;
  signatureDetails?: InvoiceSignatureDetails | null;
  lineItems?: InvoiceLineItem[];
  fieldConfidences?: Record<string, number>;
  overrideHistory?: InvoiceOverrideRecord[];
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
  lockedUntil?: Date | null;
  lockedBy?: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ExpenseCommentEntity {
  id: string;
  organizationId: string;
  expenseId: string;
  authorId: string | null;
  authorName: string;
  authorRole: string;
  body: string;
  createdAt: Date;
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

/**
 * Validates file signature bytes match the declared allowed MIME type so spoofed
 * executables/HTML/SVG payloads cannot slip through under an image/PDF/XML extension.
 */
export function validateMagicBytes(mimeType: string, buffer: Buffer): boolean {
  if (!buffer || buffer.byteLength === 0) return false;
  const mime = mimeType.toLowerCase();

  if (mime === 'application/pdf') {
    return buffer.byteLength >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mime === 'image/png') {
    return (
      buffer.byteLength >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return buffer.byteLength >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mime === 'application/xml' || mime === 'text/xml') {
    let head: string;
    if (buffer.byteLength >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
      head = buffer.subarray(2, Math.min(buffer.byteLength, 2048)).toString('utf16le');
    } else if (buffer.byteLength >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
      const sliced = Buffer.from(buffer.subarray(2, Math.min(buffer.byteLength, 2048)));
      sliced.swap16();
      head = sliced.toString('utf16le');
    } else {
      const start =
        buffer.byteLength >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf ? 3 : 0;
      head = buffer.subarray(start, Math.min(buffer.byteLength, 4096)).toString('utf8');
    }
    const trimmed = head.trimStart();
    if (!trimmed.startsWith('<')) return false;
    if (/<!(?:DOCTYPE|ENTITY)\b/i.test(head)) return false;
    if (/^<(?:!doctype\s+html|html|script|svg)\b/i.test(trimmed)) return false;
    return true;
  }
  return false;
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
  extracted: InvoiceExtractedFields | null,
  edited: Partial<InvoiceExtractedFields> | null,
): InvoiceExtractedFields {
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

export function toVendorRecord(v: VendorEntity): VendorRecord {
  return { ...v, createdAt: v.createdAt.toISOString() };
}

export function toWatchlistRecord(w: WatchlistEntryEntity): WatchlistEntry {
  return {
    id: w.id,
    organizationId: w.organizationId,
    taxCode: w.taxCode,
    companyName: w.companyName,
    riskLevel: w.riskLevel,
    reason: w.reason,
    createdAt: w.createdAt.toISOString(),
  };
}

export function toAuditEventRecord(e: AuditEventEntity): AuditEventRecord {
  return { ...e, createdAt: e.createdAt.toISOString() };
}

export function toExpenseRecord(e: ExpenseEntity): ExpenseRecord {
  return {
    ...e,
    vatRatePct: e.vatRatePct ?? null,
    proposalNote: e.proposalNote ?? null,
    proposedAt: e.proposedAt ? e.proposedAt.toISOString() : null,
    decidedAt: e.decidedAt ? e.decidedAt.toISOString() : null,
    reopenedAt: e.reopenedAt ? e.reopenedAt.toISOString() : null,
    reopenedReason: e.reopenedReason ?? null,
    cancelledAt: e.cancelledAt ? e.cancelledAt.toISOString() : null,
    cancelledReason: e.cancelledReason ?? null,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

export function toInvoiceRecord(inv: ExpenseInvoiceEntity): ExpenseInvoiceRecord {
  return {
    ...inv,
    templateCode: inv.templateCode ?? null,
    taxAuthorityCode: inv.taxAuthorityCode ?? null,
    sellerBankAccount: inv.sellerBankAccount ?? null,
    sellerBankName: inv.sellerBankName ?? null,
    hasDigitalSignature: inv.hasDigitalSignature ?? null,
    signatureValid: inv.signatureValid ?? null,
    signatureDetails: inv.signatureDetails ?? null,
    lineItems: inv.lineItems ?? [],
    fieldConfidences: inv.fieldConfidences ?? {},
    overrideHistory: inv.overrideHistory ?? [],
    createdAt: inv.createdAt.toISOString(),
    updatedAt: inv.updatedAt.toISOString(),
  };
}

export function toJobRecord(job: ExtractionJobEntity): ExtractionJobRecord {
  return {
    id: job.id,
    organizationId: job.organizationId,
    expenseId: job.expenseId,
    invoiceId: job.invoiceId,
    queueJobId: job.queueJobId,
    status: job.status,
    attempts: job.attempts,
    maxAttempts: job.maxAttempts,
    lastError: job.lastError,
    startedAt: job.startedAt ? job.startedAt.toISOString() : null,
    finishedAt: job.finishedAt ? job.finishedAt.toISOString() : null,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  };
}

export function toExpenseCommentRecord(c: ExpenseCommentEntity): ExpenseCommentRecord {
  return {
    ...c,
    createdAt: c.createdAt.toISOString(),
  };
}

export function toNotificationRecord(n: NotificationEntity): NotificationRecord {
  return {
    ...n,
    readAt: n.readAt ? n.readAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
  };
}
