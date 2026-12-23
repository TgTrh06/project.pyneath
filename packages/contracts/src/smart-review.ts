import { findingKey, riskFingerprint, type ContextualState } from './contextual-decision';
import { z } from 'zod';
import { dateTimeSchema, idSchema } from './shared';
import type { ReconciliationBundleDetail, ReconciliationDocument } from './reconciliation';

export type ReviewValue = string | number | null;
export interface ReviewConfirmation { value: ReviewValue; actorId: string; at: string }
export interface ReviewLedger {
  supersededBy?: string;
  contextual?: ContextualState;
  requiresReevaluation?: boolean;
  publicDecisionReason?: string;
  revocation?: { replacementId: string; actorId: string; reason: string; at: string; operationId: string };
  confirmations?: Record<string, ReviewConfirmation>;
  operations?: Record<string, { actorId: string; command: string }>;
  exception?: { reason: string; documentIds: string[]; messageIds: string[]; verifiedBy: string; verifiedAt: string; policyRevision: string };
  proposalKind?: 'normal' | 'exception';
  evaluatedPolicyRevision?: string;
}
export interface ReviewPolicy {
  ocrRequiredThreshold: number;
  exceptionCodes: string[];
  revision: string;
}
export interface ReviewField {
  id: string;
  documentId: string;
  filename: string;
  fieldKey: string;
  lineNo?: number;
  label: string;
  original: ReviewValue;
  value: ReviewValue;
  confidence: number | null;
  hasBaseline: boolean;
  critical: boolean;
  warning: boolean;
  required: boolean;
  confirmed: boolean;
  changed: boolean;
  groupable: boolean;
  reviewedBy?: string;
  reviewedAt?: string;
}
export interface SmartReview {
  policy: ReviewPolicy;
  fields: ReviewField[];
  requiredRemaining: number;
  correctionRate: number | null;
  exceptionEvidence?: NonNullable<ReviewLedger['exception']>;
  comparableCount: number;
  changedCount: number;
}
export interface ApprovalEligibility {
  blockers: { code: string; message: string; documentId?: string; fieldId?: string }[];
  normalAllowed: boolean;
  exceptionAllowed: boolean;
  exceptionCandidate: boolean;
  ready: boolean;
  proposalKind: 'normal' | 'exception' | null;
}
const reviewActionSchema = z.object({
  fieldKey: z.string().min(1).max(180),
  action: z.enum(['confirm', 'edit', 'revert']),
  value: z.union([z.string().max(500), z.number().finite(), z.null()]).optional(),
}).strict();
export const reviewCommandSchema = z.object({
  documentId: idSchema,
  expectedUpdatedAt: dateTimeSchema,
  expectedPolicyRevision: dateTimeSchema,
  operationId: z.uuid(),
  group: z.boolean().default(false),
  recheck: z.boolean().optional(),
  items: z.array(reviewActionSchema).max(200),
}).strict().refine(v => v.items.length > 0 || v.recheck === true, { message: 'Cần trường rà soát hoặc yêu cầu đối chiếu lại.' });
export type ReviewCommand = z.infer<typeof reviewCommandSchema>;
export const exceptionEvidenceSchema = z.object({
  expectedUpdatedAt: dateTimeSchema,
  expectedPolicyRevision: dateTimeSchema,
  reason: z.string().trim().min(5).max(2000),
  documentIds: z.array(idSchema).max(30).default([]),
  messageIds: z.array(idSchema).max(30).default([]),
}).strict().refine(v => v.documentIds.length + v.messageIds.length > 0, { message: 'Cần ít nhất một nguồn căn cứ thuộc hồ sơ.' });
export type ExceptionEvidence = z.infer<typeof exceptionEvidenceSchema>;

const scalarLabels: Record<string, string> = {
  invoiceNumber: 'Số hóa đơn', invoiceSeries: 'Ký hiệu', issueDate: 'Ngày lập',
  sellerTaxCode: 'Mã số thuế người bán', sellerBankAccount: 'Tài khoản thụ hưởng',
  sellerName: 'Tên người bán', subtotalVnd: 'Tiền hàng', vatAmountVnd: 'Thuế GTGT', totalVnd: 'Tổng thanh toán',
  poNumber: 'Số đơn hàng', grnNumber: 'Số phiếu nhập', currency: 'Tiền tệ',
};
const lineLabels: Record<string, string> = { description: 'Tên hàng', unit: 'Đơn vị', quantity: 'Số lượng', unitPriceVnd: 'Đơn giá', vatRate: 'Thuế suất', vatAmountVnd: 'Tiền thuế', lineTotalVnd: 'Thành tiền' };
const criticalKeys = new Set(['sellerTaxCode', 'sellerBankAccount', 'subtotalVnd', 'vatAmountVnd', 'totalVnd', 'quantity', 'unitPriceVnd', 'vatRate', 'lineTotalVnd', 'currency']);
export function canonicalFieldKey(key: string): string {
  const normalized = key.replace(/^vendorTaxCode$/, 'sellerTaxCode').replace(/^line_(\d+)_(.+)$/, 'lineItems.$1.$2').replace(/^lineItems\[(\d+)\]\./, 'lineItems.$1.');
  return normalized;
}
export function reviewFieldId(documentId: string, fieldKey: string): string { return `${documentId}:${canonicalFieldKey(fieldKey)}`; }
export function normalizeReviewValue(key: string, value: unknown): ReviewValue {
  if (value === null || value === undefined) return null;
  const name = key.split('.').at(-1)!;
  if (/Vnd$/.test(name) || ['quantity', 'vatRate'].includes(name)) {
    const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
    return Number.isFinite(number) ? number : null;
  }
  if (typeof value !== 'string') return null;
  return ['sellerTaxCode', 'sellerBankAccount'].includes(name) ? value.replace(/\s/g, '').trim() : value.trim();
}
function record(value: unknown): Record<string, unknown> { return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
export function documentOriginalFields(doc: ReconciliationDocument): Record<string, ReviewValue> {
  const values: Record<string, ReviewValue> = {};
  const payload = record(doc.ocrPayload);
  // XML and ocrPayload are immutable extraction results, never bundle totals/current line items.
  const source = { ...record(doc.xmlParsedFields), ...record(payload.ocrFields) };
  for (const key of Object.keys(scalarLabels)) if (source[key] !== undefined) values[key] = normalizeReviewValue(key, source[key]);
  const lines = doc.xmlParsedFields?.lineItems ?? (Array.isArray(payload.lineItems) ? payload.lineItems : Array.isArray(source.lineItems) ? source.lineItems : []);
  const numbers = lines.map(line => Number(record(line).lineNo));
  for (const raw of lines) {
    const line = record(raw), no = Number(line.lineNo);
    if (!Number.isInteger(no) || no < 1 || numbers.filter(n => n === no).length !== 1) continue;
    for (const key of Object.keys(lineLabels)) if (line[key] !== undefined) values[`lineItems.${no}.${key}`] = normalizeReviewValue(key, line[key]);
  }
  return values;
}
export function documentEffectiveFields(doc: ReconciliationDocument): Record<string, ReviewValue> {
  const values = documentOriginalFields(doc), edited = record(doc.editedFields);
  if (Array.isArray(edited.lineItems)) for (const raw of edited.lineItems) {
    const line = record(raw);
    for (const key of Object.keys(lineLabels)) if (line[key] !== undefined) values[`lineItems.${line.lineNo}.${key}`] = normalizeReviewValue(key, line[key]);
  }
  for (const [key, value] of Object.entries(edited)) {
    const canonical = canonicalFieldKey(key);
    if (Object.hasOwn(scalarLabels, canonical) || /^lineItems\.\d+\.[a-zA-Z]+$/.test(canonical)) values[canonical] = normalizeReviewValue(canonical, value);
  }
  return values;
}
export function buildSmartReview(bundle: ReconciliationBundleDetail, policy: ReviewPolicy, ledger: ReviewLedger = {}): SmartReview {
  const fields: ReviewField[] = [];
  for (const doc of bundle.documents) {
    if (!['invoice_xml', 'invoice_pdf', 'invoice_image', 'po_pdf', 'grn_pdf'].includes(doc.docType)) continue;
    const originals = documentOriginalFields(doc), effective = documentEffectiveFields(doc);
    const keys = new Set([...Object.keys(originals), ...Object.keys(effective)]);
    for (const box of doc.boundingBoxes) {
      const key = canonicalFieldKey(box.fieldKey);
      if (Object.hasOwn(scalarLabels, key) || /^lineItems\.\d+\.(description|unit|quantity|unitPriceVnd|vatRate|vatAmountVnd|lineTotalVnd)$/.test(key)) keys.add(key);
    }
    // Unmapped OCR still needs a source-reading task; it cannot be silently discarded.
    if (!keys.size || doc.docType !== 'invoice_xml' && doc.boundingBoxes.some(b => !keys.has(canonicalFieldKey(b.fieldKey)))) keys.add('$document');
    for (const key of keys) {
      const name = key.split('.').at(-1)!, id = reviewFieldId(doc.id, key);
      const boxes = doc.boundingBoxes.filter(b => canonicalFieldKey(b.fieldKey) === key);
      const valid = boxes.filter(b => Number.isFinite(b.confidence) && b.confidence >= 0 && b.confidence <= 1);
      const confidence = valid.length ? Math.min(...valid.map(b => b.confidence)) : doc.docType === 'invoice_xml' && Object.hasOwn(originals, key) ? 1 : null;
      const original = originals[key] ?? null, value = Object.hasOwn(effective, key) ? effective[key] : original;
      const relevantDiscrepancy = bundle.matchResult?.discrepancies.some(d => !d.withinTolerance && canonicalFieldKey(d.field) === key);
      const risk = bundle.matchResult?.fraudFindings.some(f =>
        /BANK/.test(f.code) ? name === 'sellerBankAccount' : /MST/.test(f.code) ? name === 'sellerTaxCode' : true);
      const warning = !!(relevantDiscrepancy || risk || boxes.some(b => b.mapping === 'ambiguous'));
      const proof = ledger.confirmations?.[id];
      const confirmed = !!proof && proof.value === value;
      const hasBaseline = Object.hasOwn(originals, key) && original !== null;
      fields.push({ id, documentId: doc.id, filename: doc.filename, fieldKey: key,
        ...(key.startsWith('lineItems.') ? { lineNo: Number(key.split('.')[1]) } : {}),
        label: key === '$document' ? 'Đọc và kiểm tra tài liệu gốc' : `${lineLabels[name] ?? scalarLabels[key] ?? key}${key.startsWith('lineItems.') ? ` · dòng ${key.split('.')[1]}` : ''}`,
        original, value, confidence, hasBaseline, critical: criticalKeys.has(name), warning,
        required: confidence === null || confidence < policy.ocrRequiredThreshold / 100 || warning,
        confirmed, changed: hasBaseline && value !== original,
        groupable: key !== '$document' && !criticalKeys.has(name) && !warning,
        ...(proof ? { reviewedBy: proof.actorId, reviewedAt: proof.at } : {}),
      });
    }
  }
  const comparableCount = fields.filter(f => f.hasBaseline).length, changedCount = fields.filter(f => f.changed).length;
  return { policy, fields, requiredRemaining: fields.filter(f => f.required && !f.confirmed).length,
    correctionRate: comparableCount ? changedCount / comparableCount : null, comparableCount, changedCount,
    ...(ledger.exception ? { exceptionEvidence: ledger.exception } : {}) };
}

export function evaluateApproval(bundle: ReconciliationBundleDetail, review: SmartReview, ledger: ReviewLedger = {}): ApprovalEligibility {
  const blockers: ApprovalEligibility['blockers'] = [];
  const add = (code: string, message: string) => blockers.push({ code, message });
  if (ledger.supersededBy || ledger.revocation) add('superseded', 'Hồ sơ đã có phiên kế tiếp. Hãy xử lý phiên hiện hành.');
  if (['approved', 'rejected', 'overridden'].includes(bundle.status)) add('final', 'Hồ sơ đã có quyết định cuối.');
  if (['uploaded', 'processing'].includes(bundle.status) || !bundle.matchResult) add('processing', 'Chưa có kết quả đối chiếu hợp lệ.');
  if (bundle.matchResult && (ledger.evaluatedPolicyRevision ? ledger.evaluatedPolicyRevision !== review.policy.revision : Date.parse(bundle.matchResult.computedAt) < Date.parse(review.policy.revision))) add('stale_policy', 'Chính sách đã thay đổi. Cần chạy lại đối chiếu.');
  if (!bundle.documents.some(d => d.docType.startsWith('invoice_'))) add('invoice', 'Thiếu chứng từ hóa đơn.');
  if (!bundle.purchaseOrder || !bundle.grn) add('references', 'Cần liên kết đơn hàng và phiếu nhập có dữ liệu đối chiếu.');
  for (const doc of bundle.documents.filter(d => d.extractionStatus !== 'extracted')) blockers.push({ code: 'extraction', message: `Chưa trích xuất thành công ${doc.filename}.`, documentId: doc.id });
  for (const field of review.fields.filter(f => f.required && !f.confirmed)) blockers.push({ code: 'ocr', message: `Cần rà soát ${field.label} · ${field.filename}.`, documentId: field.documentId, fieldId: field.id });
  if (ledger.requiresReevaluation) add('reevaluation', 'Cần đánh giá lại phiên bản điều chỉnh từ nguồn gốc.');
  if (ledger.contextual?.returned) add('internal_return', 'Cần hoàn tất yêu cầu trả về nội bộ.');
  const findings = bundle.matchResult?.fraudFindings ?? [];
  const unresolved = findings.filter(f => !ledger.contextual?.verifications.some(v => v.findingKey === findingKey(f) && v.fingerprint === riskFingerprint(bundle, review.policy.revision, v.messageIds) && v.conclusion === 'cleared'));
  if (unresolved.length || (!findings.length && (bundle.matchResult?.overallStatus === 'fraud_blocked' || bundle.status === 'fraud_flagged'))) add('risk', 'Cần xác minh cảnh báo rủi ro; xác nhận OCR không gỡ cảnh báo.');
  if (bundle.clarifications.some(t => t.status !== 'resolved')) add('clarification', 'Còn yêu cầu giải trình chưa hoàn tất.');
  const outside = bundle.matchResult?.discrepancies.filter(d => !d.withinTolerance) ?? [];
  if (outside.some(d => d.code === 'QTY_EXCEEDS_GRN') && !bundle.clarifications.some(t => t.status === 'resolved' && t.messages.length > 0)) add('quantity_clarification', 'Số lượng vượt thực nhận cần giải trình đã được xử lý.');
  const mismatch = !!outside.length || bundle.matchResult?.threeWaySummary.withinTolerance === false || bundle.matchResult?.overallStatus === 'mismatch';
  const exceptionCandidate = blockers.length === 0 && outside.length > 0 && outside.every(d => review.policy.exceptionCodes.includes(d.code));
  const evidence = ledger.exception;
  const exceptionAllowed = exceptionCandidate && !!evidence && evidence.policyRevision === review.policy.revision && evidence.reason.trim().length >= 5 &&
    evidence.documentIds.length + evidence.messageIds.length > 0 &&
    evidence.documentIds.every(id => bundle.documents.some(d => d.id === id && d.extractionStatus === 'extracted')) &&
    evidence.messageIds.every(id => bundle.clarifications.some(t => t.status === 'resolved' && t.messages.some(m => m.id === id)));
  const normalAllowed = blockers.length === 0 && !mismatch;
  if (mismatch && !exceptionAllowed) add('discrepancy', exceptionCandidate ? 'Cần Admin xác minh căn cứ ngoại lệ trước khi trình.' : 'Sai lệch vượt dung sai chưa thuộc chính sách ngoại lệ hoặc còn điều kiện chặn.');
  return { blockers, normalAllowed, exceptionAllowed, exceptionCandidate, ready: normalAllowed || exceptionAllowed, proposalKind: bundle.proposedBy ? ledger.proposalKind ?? 'normal' : null };
}

const reviewValueSchema = z.union([z.string(), z.number().finite(), z.null()]);
export const reviewPolicySchema = z.object({ ocrRequiredThreshold: z.number().min(50).max(99), exceptionCodes: z.array(z.string()), revision: dateTimeSchema });
export const smartReviewSchema = z.object({
  policy: reviewPolicySchema,
  fields: z.array(z.object({ id: z.string(), documentId: idSchema, filename: z.string(), fieldKey: z.string(), lineNo: z.number().int().positive().optional(),
    label: z.string(), original: reviewValueSchema, value: reviewValueSchema, confidence: z.number().min(0).max(1).nullable(), hasBaseline: z.boolean(),
    critical: z.boolean(), warning: z.boolean(), required: z.boolean(), confirmed: z.boolean(), changed: z.boolean(), groupable: z.boolean(), reviewedBy: idSchema.optional(), reviewedAt: dateTimeSchema.optional() })),
  requiredRemaining: z.number().int().nonnegative(), correctionRate: z.number().min(0).max(1).nullable(), comparableCount: z.number().int().nonnegative(), changedCount: z.number().int().nonnegative(),
  exceptionEvidence: z.object({ reason: z.string(), documentIds: z.array(idSchema), messageIds: z.array(idSchema), verifiedBy: idSchema, verifiedAt: dateTimeSchema, policyRevision: dateTimeSchema }).optional(),
});
export const approvalEligibilitySchema = z.object({ blockers: z.array(z.object({ code: z.string(), message: z.string(), documentId: idSchema.optional(), fieldId: z.string().optional() })),
  normalAllowed: z.boolean(), exceptionAllowed: z.boolean(), exceptionCandidate: z.boolean(), ready: z.boolean(), proposalKind: z.enum(['normal', 'exception']).nullable() });
