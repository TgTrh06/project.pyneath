import type {
  BundleStatus,
  DiscrepancyItem,
  DocType,
  ExtractionStatus,
  FraudFlag,
  OcrBoundingBox,
  OverallMatchStatus,
  PipelineTraceStep,
  RiskLevel,
  SemanticMatch,
  ThreeWaySummary,
  XmlParsedFields,
} from '@pyneath/contracts';

export const ALLOWED_UPLOAD_EXTENSIONS = new Set(['.xml', '.pdf', '.png', '.jpg', '.jpeg']);
export const MAX_UPLOAD_FILES = 10;
export const MAX_UPLOAD_FILE_BYTES = 15 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 50;
export const MAX_ZIP_UNCOMPRESSED_BYTES = 30 * 1024 * 1024;

export const SCALAR_OCR_EDITABLE_KEYS = [
  'invoiceNumber',
  'invoiceSeries',
  'issueDate',
  'vendorTaxCode',
  'sellerBankAccount',
  'subtotalVnd',
  'vatAmountVnd',
  'totalVnd',
] as const;

export const LINE_ITEM_OCR_EDITABLE_KEYS = [
  'description',
  'quantity',
  'unitPriceVnd',
  'vatRate',
  'lineTotalVnd',
] as const;

export function inferDocType(filename: string, mimeType?: string): DocType {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.xml') || mimeType?.includes('xml')) return 'invoice_xml';
  if (/\.(png|jpe?g)$/.test(lower) || mimeType?.startsWith('image/')) return 'invoice_image';
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
    const base = lower.split(/[\\/]/).pop() ?? lower;
    if (/^(?:po[-_ ]|purchase[-_ ]order)/.test(base)) return 'po_pdf';
    if (/^(?:grn[-_ ]|goods[-_ ]receipt)/.test(base)) return 'grn_pdf';
    if (/^(?:dn[-_ ]|delivery[-_ ]note)/.test(base)) return 'delivery_note';
    return 'invoice_pdf';
  }
  return 'supporting_doc';
}

export function normalizeBundleStem(filename: string): string {
  const base = (filename.split(/[\\/]/).pop() ?? filename).replace(/\.[^.]+$/, '');
  return base
    .replace(/[-_](?:tampered|scan|bec|signed|copy|v\d+)$/i, '')
    .trim()
    .toUpperCase();
}

export function computeOcrTotalFieldsCount(
  scalarFields: Record<string, unknown>,
  lineItemsCount: number,
): number {
  const presentScalars = SCALAR_OCR_EDITABLE_KEYS.filter(key => {
    const value = scalarFields[key];
    return value !== undefined && value !== null && value !== '';
  }).length;
  return Math.max(1, Math.max(presentScalars, 4) + lineItemsCount * LINE_ITEM_OCR_EDITABLE_KEYS.length);
}

export function computeFieldCorrectionRate(editedCount: number, totalCount: number): number {
  if (editedCount <= 0) return 0;
  const safeTotal = Math.max(1, totalCount);
  return Math.min(1, Number((editedCount / safeTotal).toFixed(4)));
}

export interface VendorRecord {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  taxCode: string;
  email: string;
  status: 'active' | 'suspended';
  createdAt: Date;
}

export interface VendorBankAccountRecord {
  id: string;
  organizationId: string;
  vendorId: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  isVerified: boolean;
  isPrimary: boolean;
  verifiedBy: string | null;
  verifiedAt: Date | null;
  createdAt: Date;
}

export interface MstWatchlistRecord {
  id: string;
  organizationId: string;
  taxCode: string;
  companyName: string;
  riskLevel: 'high' | 'critical';
  reason: string;
  createdBy: string | null;
  createdAt: Date;
}

export interface TolerancePolicyRecord {
  ocrRequiredThreshold?: number;
  exceptionCodes?: string[];
  id: string;
  organizationId: string;
  name: string;
  priceTolerancePct: number;
  qtyTolerancePct: number;
  amountToleranceVnd: number;
  autoApproveMaxVnd: number;
  isDefault: boolean;
  updatedAt: Date;
}

export interface PoLineItemRecord {
  id: string;
  purchaseOrderId: string;
  lineNo: number;
  sku: string;
  description: string;
  unit: string;
  quantity: number;
  unitPriceVnd: number;
  vatRate: number;
  lineTotalVnd: number;
}

export interface PurchaseOrderRecord {
  id: string;
  organizationId: string;
  vendorId: string;
  poNumber: string;
  currency: string;
  subtotalVnd: number;
  vatVnd: number;
  totalVnd: number;
  status: string;
  issuedAt: Date;
  createdAt: Date;
  lineItems: PoLineItemRecord[];
}

export interface GrnLineItemRecord {
  id: string;
  grnId: string;
  poLineItemId: string | null;
  lineNo: number;
  description: string;
  receivedQty: number;
  unit: string;
}

export interface GrnRecord {
  id: string;
  organizationId: string;
  purchaseOrderId: string;
  vendorId: string;
  grnNumber: string;
  warehouse: string;
  receivedAt: Date;
  createdAt: Date;
  lineItems: GrnLineItemRecord[];
}

export interface BundleRecord {
  reviewLedger?: import('@pyneath/contracts').ReviewLedger;
  id: string;
  organizationId: string;
  vendorId: string;
  vendorName?: string;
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
  submittedBy: string | null;
  proposedBy: string | null;
  proposedAt: Date | null;
  decidedBy: string | null;
  decisionReason: string | null;
  decidedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentRecord {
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
  extractionStatus: ExtractionStatus;
  extractionProvider: string | null;
  ocrPayload: Record<string, unknown> | null;
  boundingBoxes: OcrBoundingBox[];
  xmlParsedFields: XmlParsedFields | null;
  editedFields: Record<string, unknown> | null;
  createdAt: Date;
}

export interface InvoiceLineItemRecord {
  id: string;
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
}

export interface MatchResultRecord {
  id: string;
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
  computedAt: Date;
}

export interface ClarificationMessageRecord {
  id: string;
  threadId: string;
  organizationId: string;
  authorId: string | null;
  authorRole: string;
  body: string;
  isAiDraft: boolean;
  createdAt: Date;
}

export interface ClarificationThreadRecord {
  id: string;
  bundleId: string;
  organizationId: string;
  invoiceLineItemId: string | null;
  subject: string;
  status: 'open' | 'vendor_replied' | 'resolved';
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  messages: ClarificationMessageRecord[];
}

export interface AuditEventRecord {
  id: string;
  organizationId: string;
  seq: number;
  bundleId: string | null;
  actorId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  payload: Record<string, unknown>;
  prevHash: string;
  eventHash: string;
  createdAt: Date;
}
