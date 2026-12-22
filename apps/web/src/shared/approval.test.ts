import { describe, expect, it } from 'vitest';
import { getApprovalBlockers, getApprovalMethod, type ReconciliationBundleDetail } from '@pyneath/contracts';

const fixture = () => ({
  status: 'proposed_approval', purchaseOrderId: 'po-123', grnId: 'grn-123', purchaseOrder: {}, grn: {}, proposedBy: null,
  documents: [{ docType: 'invoice_xml', extractionStatus: 'extracted', boundingBoxes: [] }],
  clarifications: [], matchResult: { overallStatus: 'matched', threeWaySummary: { withinTolerance: true }, discrepancies: [], fraudFindings: [] },
}) as unknown as ReconciliationBundleDetail;

describe('approval evidence and authority', () => {
  it('allows direct and self approval with the same evidence requirements', () => {
    const bundle = fixture();
    expect(getApprovalMethod(bundle, 'admin')).toBe('direct');
    expect(getApprovalBlockers(bundle)).toEqual([]);
    bundle.proposedBy = 'admin';
    expect(getApprovalMethod(bundle, 'admin')).toBe('self');
    expect(getApprovalMethod(bundle, 'other')).toBe('standard');
    expect(getApprovalBlockers(bundle)).toEqual([]);
  });
  it.each(['processing', 'uploaded', 'approved', 'rejected', 'overridden', 'needs_review', 'fraud_flagged'] as const)('blocks %s', status => {
    expect(getApprovalBlockers({ ...fixture(), status }).length).toBeGreaterThan(0);
  });
  it('requires invoice, references and persisted matching evidence', () => {
    const bundle = fixture();
    bundle.documents = [];
    bundle.purchaseOrderId = bundle.grnId = null;
    bundle.purchaseOrder = bundle.grn = null;
    bundle.matchResult = null;
    expect(getApprovalBlockers(bundle)).toHaveLength(4);
  });
  it('blocks OCR, out-of-tolerance results, unresolved risk and clarification', () => {
    const bundle = fixture();
    bundle.documents[0].extractionStatus = 'failed';
    expect(getApprovalBlockers(bundle)).toContain('Cần hoàn tất rà soát OCR bắt buộc.');
    bundle.matchResult!.threeWaySummary.withinTolerance = false;
    expect(getApprovalBlockers(bundle)).toContain('Sai lệch cần xử lý hoặc căn cứ ngoại lệ chưa được xác minh.');
    bundle.matchResult!.fraudFindings.push({ code: 'DUPLICATE_INVOICE', severity: 'high', message: 'Duplicate' } as never);
    bundle.clarifications.push({ status: 'open' } as never);
    expect(getApprovalBlockers(bundle).length).toBe(4);
  });
});
