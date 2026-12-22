import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyWork } from '../src/modules/reconciliation/application/work-classification';
import type { BundleRecord, DocumentRecord, MatchResultRecord, ClarificationThreadRecord } from '../src/modules/reconciliation/domain/reconciliation';
const bundle = (status = 'proposed_approval') => ({ status, purchaseOrderId: 'po', grnId: 'grn', proposedBy: null }) as unknown as BundleRecord;
const docs = [{ docType: 'invoice_xml', extractionStatus: 'extracted', boundingBoxes: [] }] as unknown as DocumentRecord[];
const match = { overallStatus: 'matched', threeWaySummary: { withinTolerance: true }, discrepancies: [], fraudFindings: [] } as unknown as MatchResultRecord;
const thread = (status: string) => [{ status }] as ClarificationThreadRecord[];
test('system processing is waiting, clean unproposed evidence needs human action', () => {
  assert.equal(classifyWork('admin', bundle('processing'), docs, match, []).workGroup, 'waiting');
  assert.deepEqual(classifyWork('accountant', bundle(), docs, match, []).workReasons, ['ready_to_submit']);
  assert.equal(classifyWork('admin', { ...bundle(), proposedBy: 'admin' }, docs, match, []).workGroup, 'awaiting_approval');
});
test('one bundle can have multiple reasons without multiple work groups', () => {
  const result = classifyWork('admin', bundle('needs_review'), docs,
    { ...match, discrepancies: [{ withinTolerance: false }] as never, fraudFindings: [{}] as never }, thread('vendor_replied'));
  assert.equal(result.workGroup, 'needs_action');
  assert.deepEqual(result.workReasons, ['ocr_review', 'discrepancy', 'risk_verification', 'response_received']);
});
test('supplier sees only its responsibility and generic waiting reasons', () => {
  const risky = bundle('fraud_flagged');
  assert.deepEqual(classifyWork('vendor', risky, docs, match, thread('open')), { workGroup: 'needs_action', workReasons: ['reply_required'] });
  assert.deepEqual(classifyWork('vendor', risky, docs, match, thread('vendor_replied')), { workGroup: 'waiting', workReasons: ['awaiting_response'] });
  assert.equal(classifyWork('admin', bundle(), docs, match, thread('open')).workGroup, 'waiting');
});
test('completed wins over stale evidence, extraction failure requires action', () => {
  assert.deepEqual(classifyWork('admin', bundle('approved'), [], undefined, thread('open')), { workGroup: 'completed', workReasons: [] });
  assert.deepEqual(classifyWork('admin', bundle('processing'), [{ ...docs[0], extractionStatus: 'failed' }], match, []),
    { workGroup: 'needs_action', workReasons: ['extraction_failed'] });
});
