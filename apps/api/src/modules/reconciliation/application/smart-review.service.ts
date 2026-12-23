import {
  buildSmartReview, canonicalFieldKey, documentEffectiveFields, evaluateApproval, normalizeReviewValue,
  reviewFieldId, type ExceptionEvidence, type ReviewCommand, type ReviewLedger, type ReviewPolicy,
  type ReconciliationBundleDetail,
} from '@pyneath/contracts';
import type { AccountIdentity } from '../../identity/public-api';
import { BusinessError } from '../../../shared/kernel/business-error';
import type { Clock } from '../../../shared/kernel/clock';
import type { UnitOfWork } from '../../../shared/kernel/unit-of-work';
import type { TolerancePolicyRecord } from '../domain/reconciliation';
import type { AgentClientPort, BundleDetailRecord, EvaluateBundleInput, ReconciliationRepository } from './reconciliation.ports';
import { projectBundleDetail } from './reconciliation.projection';

export function projectReviewPolicy(policy: TolerancePolicyRecord): ReviewPolicy {
  return { ocrRequiredThreshold: policy.ocrRequiredThreshold ?? 85, exceptionCodes: policy.exceptionCodes ?? [], revision: policy.updatedAt.toISOString() };
}
export function projectSmartDetail(detail: BundleDetailRecord, policy: TolerancePolicyRecord): ReconciliationBundleDetail {
  const bundle = projectBundleDetail(detail);
  const review = buildSmartReview(bundle, projectReviewPolicy(policy), detail.bundle.reviewLedger);
  const eligibility = evaluateApproval(bundle, review, detail.bundle.reviewLedger);
  return { ...bundle, replacementId: bundle.replacementId, contextual: detail.bundle.reviewLedger?.contextual, smartReview: review, eligibility, correctionRate: review.correctionRate,
    reviewRequiredCount: ['approved', 'rejected', 'overridden'].includes(bundle.status) ? 0 : review.requiredRemaining,
    workflowState: bundle.replacementId ? 'completed' : ['approved', 'rejected', 'overridden'].includes(bundle.status) ? 'completed' :
      bundle.status === 'uploaded' || bundle.status === 'processing' ? bundle.documents.some(d => d.extractionStatus === 'failed') ? 'needs_action' : 'processing' :
        bundle.proposedBy && eligibility.ready ? 'awaiting_approval' : eligibility.ready ? 'ready_to_submit' : 'needs_action' };
}

export class SmartReviewService {
  constructor(private readonly repository: ReconciliationRepository, private readonly agent: AgentClientPort,
    private readonly transactions: UnitOfWork, private readonly clock: Clock) {}

  private assertActor(actor: AccountIdentity, detail: BundleDetailRecord) {
    if (!['admin', 'accountant'].includes(actor.role) || detail.bundle.organizationId !== actor.organizationId) throw new BusinessError('FORBIDDEN');
  }
  private assertOpen(detail: BundleDetailRecord) {
    if (detail.bundle.reviewLedger?.supersededBy || detail.bundle.reviewLedger?.revocation || ['approved', 'rejected', 'overridden', 'uploaded', 'processing'].includes(detail.bundle.status)) throw new BusinessError('STATE_CONFLICT');
  }
  async detail(actor: AccountIdentity, id: string): Promise<ReconciliationBundleDetail> {
    const detail = await this.repository.getBundleDetail(id);
    if (!detail) throw new BusinessError('NOT_FOUND');
    this.assertActor(actor, detail);
    return projectSmartDetail(detail, await this.repository.ensureDefaultTolerancePolicy(actor.organizationId));
  }
  private async evaluationInput(detail: BundleDetailRecord, policy: TolerancePolicyRecord, ledger: ReviewLedger): Promise<EvaluateBundleInput> {
    const bundle = projectBundleDetail(detail);
    const review = buildSmartReview(bundle, projectReviewPolicy(policy), ledger);
    const primary = detail.documents.find(d => d.docType === 'invoice_xml') ?? detail.documents.find(d => d.docType.startsWith('invoice_'));
    const [banks, watchlist, duplicates] = await Promise.all([
      this.repository.listVendorBankAccounts(detail.bundle.organizationId, detail.bundle.vendorId),
      this.repository.listMstWatchlist(detail.bundle.organizationId),
      this.repository.findExistingDuplicateInputs(detail.bundle.organizationId, [detail.bundle.id, ...(detail.bundle.parentBundleId ? [detail.bundle.parentBundleId] : [])]),
    ]);
    return {
      requireAuthoritativeEvaluation: true,
      bundleId: detail.bundle.id, organizationId: detail.bundle.organizationId,
      documents: detail.documents.map(doc => {
        const dto = bundle.documents.find(d => d.id === doc.id)!;
        const fields = documentEffectiveFields(dto);
        const numbers = [...new Set(Object.keys(fields).filter(k => k.startsWith('lineItems.')).map(k => Number(k.split('.')[1])))];
        const lines = numbers.map(no => {
          const original = (Array.isArray(doc.ocrPayload?.lineItems) ? doc.ocrPayload.lineItems : doc.xmlParsedFields?.lineItems ?? []) as Record<string, unknown>[];
          const confidence = Number(original.find(l => l.lineNo === no)?.confidence ?? (doc.docType === 'invoice_xml' ? 1 : 0));
          const get = (key: string) => fields[`lineItems.${no}.${key}`];
          return { lineNo: no, description: String(get('description') ?? ''), unit: String(get('unit') ?? ''), quantity: Number(get('quantity') ?? 0),
            unitPriceVnd: Number(get('unitPriceVnd') ?? 0), vatRate: Number(get('vatRate') ?? 0),
            vatAmountVnd: Number(get('vatAmountVnd') ?? 0), lineTotalVnd: Number(get('lineTotalVnd') ?? 0), confidence };
        });
        const scoped = review.fields.filter(f => f.documentId === doc.id);
        return { documentId: doc.id, filename: doc.filename, docType: doc.docType, xmlParsedFields: doc.xmlParsedFields,
          ocrFields: (doc.ocrPayload?.ocrFields ?? {}) as Record<string, unknown>, editedFields: { ...doc.editedFields, lineItems: lines.length ? lines : undefined },
          lineItems: lines.length ? lines : primary?.id === doc.id ? detail.lineItems : [], sha256: doc.sha256,
          boundingBoxes: doc.boundingBoxes, requiredReviewKeys: scoped.filter(f => f.required).map(f => f.fieldKey),
          confirmedReviewKeys: scoped.filter(f => f.confirmed).map(f => f.fieldKey) };
      }),
      purchaseOrder: detail.purchaseOrder ? { ...detail.purchaseOrder, vendorTaxCode: detail.vendor?.taxCode ?? detail.bundle.vendorTaxCode ?? '' } : null,
      grn: detail.grn,
      tolerancePolicy: { ...policy, ocrRequiredThreshold: policy.ocrRequiredThreshold ?? 85 },
      verifiedBankAccounts: banks, mstWatchlist: watchlist, ...duplicates,
    };
  }

  async review(actor: AccountIdentity, bundleId: string, command: ReviewCommand): Promise<ReconciliationBundleDetail> {
    const detail = await this.repository.getBundleDetail(bundleId);
    if (!detail) throw new BusinessError('NOT_FOUND');
    this.assertActor(actor, detail);
    const originalLedger = detail.bundle.reviewLedger ?? {};
    const receipt = originalLedger.operations?.[command.operationId];
    const serialized = JSON.stringify(command);
    if (receipt) {
      if (receipt.actorId !== actor.id || receipt.command !== serialized) throw new BusinessError('STATE_CONFLICT');
      return this.detail(actor, bundleId);
    }
    this.assertOpen(detail);
    const policy = await this.repository.ensureDefaultTolerancePolicy(actor.organizationId);
    if (detail.bundle.updatedAt.toISOString() !== command.expectedUpdatedAt || policy.updatedAt.toISOString() !== command.expectedPolicyRevision) throw new BusinessError('STATE_CONFLICT');
    const doc = detail.documents.find(d => d.id === command.documentId);
    if (!doc || doc.extractionStatus !== 'extracted') throw new BusinessError('NOT_FOUND');
    const projected = projectSmartDetail(detail, policy);
    const ledger: ReviewLedger = structuredClone(originalLedger);
    ledger.confirmations ??= {};
    ledger.operations ??= {};
    const edited: Record<string, unknown> = { ...doc.editedFields };
    delete edited._reviewed;
    const now = new Date(Math.max(this.clock.now().getTime(), detail.bundle.updatedAt.getTime() + 1));
    if (command.items.length > 1 && !command.group) throw new BusinessError('VALIDATION_FAILED');
    const seen = new Set<string>();
    let changed = false;
    const events: Record<string, unknown>[] = [];
    for (const item of command.items) {
      const key = canonicalFieldKey(item.fieldKey);
      const field = projected.smartReview!.fields.find(f => f.documentId === doc.id && f.fieldKey === key);
      if (!field || seen.has(key) || (command.group && (!field.groupable || item.action !== 'confirm'))) throw new BusinessError('VALIDATION_FAILED');
      seen.add(key);
      if (item.action === 'confirm' && field.fieldKey !== '$document' && field.value === null) throw new BusinessError('VALIDATION_FAILED');
      if (item.action !== 'edit' && item.value !== undefined) throw new BusinessError('VALIDATION_FAILED');
      if (item.action === 'revert' && !field.hasBaseline) throw new BusinessError('VALIDATION_FAILED');
      const next = item.action === 'confirm' ? field.value : item.action === 'revert' ? field.original : normalizeReviewValue(key, item.value);
      const numeric = /Vnd$/.test(key) || /\.(quantity|vatRate)$/.test(key);
      if (item.action === 'edit' && (key === '$document' || next === null || next === '' || numeric && (typeof next !== 'number' || next < 0 || /Vnd$/.test(key) && !Number.isSafeInteger(next) || key.endsWith('vatRate') && next > 100))) throw new BusinessError('VALIDATION_FAILED');
      if (item.action !== 'confirm') {
        changed ||= next !== field.value;
        edited[key] = next;
      }
      ledger.confirmations[reviewFieldId(doc.id, key)] = { value: next, actorId: actor.id, at: now.toISOString() };
      events.push({ documentId: doc.id, fieldKey: key, action: item.action, before: field.value, after: next });
    }
    if (changed) { delete ledger.exception; delete ledger.proposalKind; }
    ledger.operations[command.operationId] = { actorId: actor.id, command: serialized };
    const nextDetail = structuredClone(detail);
    nextDetail.documents.find(d => d.id === doc.id)!.editedFields = edited;
    nextDetail.bundle.reviewLedger = ledger;
    const evaluation = await this.evaluationInput(nextDetail, policy, ledger);
    const evalResult = await this.agent.evaluateBundle(evaluation);
    if (ledger.exception && JSON.stringify(detail.matchResult?.discrepancies) !== JSON.stringify(evalResult.discrepancies)) { delete ledger.exception; delete ledger.proposalKind; changed = true; }
    ledger.evaluatedPolicyRevision = policy.updatedAt.toISOString();
    if (command.recheck) { delete ledger.exception; delete ledger.proposalKind; changed = true; }
    const nextProjected = projectSmartDetail(nextDetail, policy);
    const metric = nextProjected.smartReview!;
    const effectiveDoc = documentEffectiveFields(nextProjected.documents.find(d => d.id === doc.id)!);
    const primary = nextDetail.documents.find(d => d.docType === 'invoice_xml') ?? nextDetail.documents.find(d => d.docType.startsWith('invoice_'));
    const primaryInput = evaluation.documents.find(d => d.documentId === primary?.id);
    const matches = new Map(evalResult.semanticMatches.map(m => [m.invoiceLineNo, m]));
    await this.transactions.run(async context => {
      const current = await this.repository.findBundleRawById(bundleId, context);
      const lockedPolicy = await this.repository.ensureDefaultTolerancePolicy(actor.organizationId, context);
      if (!current || current.updatedAt.toISOString() !== command.expectedUpdatedAt || lockedPolicy.updatedAt.getTime() !== policy.updatedAt.getTime()) throw new BusinessError('STATE_CONFLICT');
      await this.repository.updateBundleAfterOcrEdit({
        bundleId, documentId: doc.id, editedFields: edited, status: evalResult.recommendedStatus, riskLevel: evalResult.riskLevel,
        invoiceNumber: primary?.id === doc.id ? String(effectiveDoc.invoiceNumber ?? detail.bundle.invoiceNumber ?? '') : detail.bundle.invoiceNumber,
        invoiceSeries: primary?.id === doc.id ? String(effectiveDoc.invoiceSeries ?? detail.bundle.invoiceSeries ?? '') : detail.bundle.invoiceSeries,
        vendorTaxCode: primary?.id === doc.id ? String(effectiveDoc.sellerTaxCode ?? detail.bundle.vendorTaxCode ?? '') : detail.bundle.vendorTaxCode,
        editedFieldKeys: metric.fields.filter(f => f.changed).map(f => f.id), ocrEditedFieldsCount: metric.changedCount,
        ocrTotalFieldsCount: metric.comparableCount, fieldCorrectionRate: metric.correctionRate ?? 0,
        lineItems: (primaryInput?.lineItems ?? []).map(line => {
          const existing = detail.lineItems.find(l => l.lineNo === line.lineNo), match = matches.get(line.lineNo);
          return { ...line, matchedPoLineId: match?.poLineId ?? existing?.matchedPoLineId ?? null,
            matchedGrnLineId: match?.grnLineId ?? existing?.matchedGrnLineId ?? null,
            semanticScore: match?.similarityScore ?? existing?.semanticScore ?? null, matchExplanation: match?.explanationVi ?? existing?.matchExplanation ?? null };
        }),
        matchResult: evalResult, updatedAt: now,
      }, context);
      delete ledger.requiresReevaluation;
      await this.repository.saveReviewLedger(bundleId, ledger, now, context, changed);
      await this.repository.appendAuditEvent({ organizationId: actor.organizationId, bundleId, actorId: actor.id, actorRole: actor.role,
        action: 'OCR_REVIEW_RECORDED', targetType: 'reconciliation_document', targetId: doc.id,
        payload: { operationId: command.operationId, changes: events, policyRevision: policy.updatedAt.toISOString(), correctionRate: metric.correctionRate }, createdAt: now }, context);
    });
    return this.detail(actor, bundleId);
  }

  async verifyException(actor: AccountIdentity, bundleId: string, input: ExceptionEvidence): Promise<ReconciliationBundleDetail> {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    await this.transactions.run(async context => {
      await this.repository.findBundleRawById(bundleId, context);
      const detail = await this.repository.getBundleDetail(bundleId, context);
      if (!detail) throw new BusinessError('NOT_FOUND');
      this.assertActor(actor, detail); this.assertOpen(detail);
      const policy = await this.repository.ensureDefaultTolerancePolicy(actor.organizationId, context);
      if (detail.bundle.updatedAt.toISOString() !== input.expectedUpdatedAt || policy.updatedAt.toISOString() !== input.expectedPolicyRevision ||
        !projectSmartDetail(detail, policy).eligibility?.exceptionCandidate) throw new BusinessError('STATE_CONFLICT');
      if (input.documentIds.some(id => !detail.documents.some(d => d.id === id && d.extractionStatus === 'extracted')) ||
        input.messageIds.some(id => !detail.clarifications.some(t => t.status === 'resolved' && t.messages.some(m => m.id === id)))) throw new BusinessError('FORBIDDEN');
      const now = new Date(Math.max(this.clock.now().getTime(), detail.bundle.updatedAt.getTime() + 1)), ledger = structuredClone(detail.bundle.reviewLedger ?? {});
      ledger.exception = { ...input, verifiedBy: actor.id, verifiedAt: now.toISOString(), policyRevision: policy.updatedAt.toISOString() };
      await this.repository.saveReviewLedger(bundleId, ledger, now, context, true);
      await this.repository.appendAuditEvent({ organizationId: actor.organizationId, bundleId, actorId: actor.id, actorRole: actor.role,
        action: 'EXCEPTION_EVIDENCE_VERIFIED', targetType: 'reconciliation_bundle', targetId: bundleId,
        payload: { reason: input.reason, documentIds: input.documentIds, messageIds: input.messageIds, policyRevision: policy.updatedAt.toISOString() }, createdAt: now }, context);
    });
    return this.detail(actor, bundleId);
  }
}
