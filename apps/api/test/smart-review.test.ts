import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { buildSmartReview, evaluateApproval, documentEffectiveFields, reviewCommandSchema, type ReconciliationBundleDetail, type ReviewLedger, type ReviewCommand } from '@pyneath/contracts';
import { SmartReviewService, projectSmartDetail } from '../src/modules/reconciliation/application/smart-review.service';
import type { ReconciliationRepository, BundleDetailRecord, AgentClientPort } from '../src/modules/reconciliation/application/reconciliation.ports';
import type { AccountIdentity } from '../src/modules/identity/public-api';
import type { UnitOfWork } from '../src/shared/kernel/unit-of-work';

const org = randomUUID(), actor = { id: randomUUID(), organizationId: org, role: 'accountant' } as AccountIdentity;
const admin = { ...actor, id: randomUUID(), role: 'admin' } as AccountIdentity;
const revision = '2026-12-01T00:00:00.000Z', stamp = '2026-12-02T00:00:00.000Z';
const policy = { ocrRequiredThreshold: 85, exceptionCodes: ['TOTAL_AMOUNT_MISMATCH'], revision };
function fixture(): ReconciliationBundleDetail {
  const id = randomUUID();
  return { id, organizationId: org, vendorId: randomUUID(), purchaseOrderId: randomUUID(), grnId: randomUUID(), bundleCode: 'HS-TEST', version: 1,
    status: 'needs_review', riskLevel: 'low', fieldCorrectionRate: 0, ocrEditedFieldsCount: 0, ocrTotalFieldsCount: 0, editedFieldKeys: [],
    submittedBy: actor.id, proposedBy: null, proposedAt: null, decidedAt: null, decidedBy: null, decisionReason: null, parentBundleId: null,
    invoiceNumber: '001', invoiceSeries: 'A', vendorTaxCode: '0100109106', createdAt: stamp, updatedAt: stamp, vendor: null,
    purchaseOrder: { id: randomUUID(), lineItems: [{ lineNo: 1 }] }, grn: { id: randomUUID(), lineItems: [{ lineNo: 1 }] },
    documents: [{ id: randomUUID(), bundleId: id, docType: 'invoice_pdf', filename: 'invoice.pdf', mimeType: 'application/pdf', byteSize: 10, sha256: 'a'.repeat(64), storageBackend: 'local',
      extractionStatus: 'extracted', extractionProvider: 'test', createdAt: stamp, xmlParsedFields: null, editedFields: null,
      ocrPayload: { ocrFields: { invoiceNumber: '001', sellerTaxCode: '0100109106', totalVnd: 100000 }, lineItems: [{ lineNo: 1, description: 'Giấy', quantity: 2, unitPriceVnd: 50000, lineTotalVnd: 100000, confidence: .8 }] },
      boundingBoxes: [{ id: 'number', fieldKey: 'invoiceNumber', confidence: .84, needsReview: true, page: 1, text: '001', bbox: [.1,.1,.2,.1] }, { id: 'total', fieldKey: 'totalVnd', confidence: .84999, needsReview: true, page: 1, text: '100000', bbox: [.1,.2,.2,.1] }] }],
    lineItems: [], clarifications: [], matchResult: { id: randomUUID(), bundleId: id, organizationId: org, computedAt: stamp, overallStatus: 'matched',
      threeWaySummary: { withinTolerance: true }, discrepancies: [], fraudFindings: [], semanticMatches: [], pipelineTrace: [], aiTriageSummary: '', aiDraftClarification: '' },
  } as unknown as ReconciliationBundleDetail;
}
function harness() {
  const dto = fixture();
  const state = { bundle: { ...dto, createdAt: new Date(stamp), updatedAt: new Date(stamp), reviewLedger: {} }, vendor: null,
    documents: dto.documents.map(doc => ({ ...doc, organizationId: org, storageKey: 'fixture', createdAt: new Date(stamp) })), lineItems: [],
    purchaseOrder: { ...dto.purchaseOrder, issuedAt: new Date(stamp), createdAt: new Date(stamp) }, grn: { ...dto.grn, receivedAt: new Date(stamp), createdAt: new Date(stamp) }, clarifications: [], matchResult: { ...dto.matchResult, computedAt: new Date(stamp) } } as unknown as BundleDetailRecord;
  const dbPolicy = { ...policy, updatedAt: new Date(revision), organizationId: org, priceTolerancePct: 2, qtyTolerancePct: 0, amountToleranceVnd: 50000, autoApproveMaxVnd: 0 };
  const audit: unknown[] = []; let evaluations = 0, fail = false;
  const repository = { getBundleDetail: async () => structuredClone(state), findBundleRawById: async () => structuredClone(state.bundle),
    ensureDefaultTolerancePolicy: async () => structuredClone(dbPolicy), listVendorBankAccounts: async () => [], listMstWatchlist: async () => [], findExistingDuplicateInputs: async () => ({ existingDocuments: [], existingInvoices: [] }),
    updateBundleAfterOcrEdit: async (input: Record<string, unknown>) => { Object.assign(state.bundle, { status: input.status, updatedAt: input.updatedAt }); state.documents.find(d => d.id === input.documentId)!.editedFields = input.editedFields as Record<string, unknown>; state.matchResult = { ...state.matchResult!, ...(input.matchResult as object), computedAt: input.updatedAt as Date }; },
    saveReviewLedger: async (_id: string, ledger: ReviewLedger, now: Date, _ctx: unknown, reset = true) => { state.bundle.reviewLedger = structuredClone(ledger); state.bundle.updatedAt = now; if (reset) { state.bundle.proposedBy = null; state.bundle.proposedAt = null; } },
    appendAuditEvent: async (event: unknown) => { audit.push(event); },
  } as unknown as ReconciliationRepository;
  const agent = { evaluateBundle: async () => { evaluations++; if (fail) throw new Error('Agent unavailable'); return { ...state.matchResult!, recommendedStatus: 'proposed_approval', riskLevel: 'low' }; } } as unknown as AgentClientPort;
  let tail = Promise.resolve();
  const transactions = { run: (work: (context: object) => Promise<unknown>) => { const result = tail.then(() => work({})); tail = result.then(() => undefined, () => undefined); return result; } } as UnitOfWork;
  const service = new SmartReviewService(repository, agent, transactions, { now: () => new Date('2026-12-03T00:00:00Z') });
  const command = (items: ReviewCommand['items'], group = false): ReviewCommand => ({ documentId: state.documents[0].id, expectedUpdatedAt: state.bundle.updatedAt.toISOString(), expectedPolicyRevision: dbPolicy.updatedAt.toISOString(), operationId: randomUUID(), group, items });
  return { dto, state, dbPolicy, service, command, audit, evaluations: () => evaluations, fail: () => { fail = true; } };
}

test('review identity scopes repeated fields by document and line; thresholds compare unrounded values', () => {
  const bundle = fixture(), doc = bundle.documents[0];
  bundle.documents.push({ ...structuredClone(doc), id: randomUUID(), filename: 'second.pdf' });
  let review = buildSmartReview(bundle, policy);
  const total = review.fields.find(f => f.fieldKey === 'totalVnd')!;
  assert.equal(total.required, true);
  const ledger = { confirmations: { [total.id]: { actorId: actor.id, at: stamp, value: 100000 } } };
  review = buildSmartReview(bundle, policy, ledger);
  assert.equal(review.fields.filter(f => f.fieldKey === 'totalVnd' && f.confirmed).length, 1);
  doc.boundingBoxes.find(b => b.fieldKey === 'totalVnd')!.confidence = .85;
  assert.equal(buildSmartReview(bundle, policy).fields.find(f => f.id === total.id)!.required, false);
  assert.ok(review.fields.find(f => f.fieldKey === 'lineItems.1.quantity')!.critical);
});

test('confirmation does not change confidence or correction rate; edits deduplicate and reverting reduces rate', async () => {
  const h = harness(); const raw = structuredClone(h.state.documents[0].ocrPayload), boxes = structuredClone(h.state.documents[0].boundingBoxes);
  await h.service.review(actor, h.state.bundle.id, h.command([{ fieldKey: 'invoiceNumber', action: 'confirm' }]));
  assert.equal((await h.service.detail(actor, h.state.bundle.id)).correctionRate, 0);
  for (const value of ['002', '003']) await h.service.review(actor, h.state.bundle.id, h.command([{ fieldKey: 'invoiceNumber', action: 'edit', value }]));
  let result = await h.service.detail(actor, h.state.bundle.id);
  assert.equal(result.smartReview!.changedCount, 1); assert.ok(result.correctionRate! > 0);
  await h.service.review(actor, h.state.bundle.id, h.command([{ fieldKey: 'invoiceNumber', action: 'revert' }]));
  result = await h.service.detail(actor, h.state.bundle.id); assert.equal(result.correctionRate, 0);
  assert.deepEqual(h.state.documents[0].ocrPayload, raw); assert.deepEqual(h.state.documents[0].boundingBoxes, boxes);
});

test('group confirmation is atomic and cannot include critical/warning fields', async () => {
  const h = harness(); const command = h.command([{ fieldKey: 'invoiceNumber', action: 'confirm' }, { fieldKey: 'totalVnd', action: 'confirm' }], true);
  await assert.rejects(h.service.review(actor, h.state.bundle.id, command));
  assert.equal(h.audit.length, 0); assert.equal(h.evaluations(), 0); assert.deepEqual(h.state.bundle.reviewLedger, {});
  await h.service.review(actor, h.state.bundle.id, h.command([{ fieldKey: 'invoiceNumber', action: 'confirm' }], true));
  assert.equal(h.audit.length, 1);
});

test('idempotent retry returns current result without a second evaluation or audit; changed payload conflicts', async () => {
  const h = harness(), command = h.command([{ fieldKey: 'invoiceNumber', action: 'edit', value: '005' }]);
  await h.service.review(actor, h.state.bundle.id, command); await h.service.review(actor, h.state.bundle.id, command);
  assert.equal(h.audit.length, 1); assert.equal(h.evaluations(), 1);
  await assert.rejects(h.service.review(actor, h.state.bundle.id, { ...command, items: [{ fieldKey: 'invoiceNumber', action: 'confirm' }] }));
  await assert.rejects(h.service.review(admin, h.state.bundle.id, command));
});

test('concurrent edits, stale policy, Agent errors and cross-organization access cannot partially commit', async () => {
  const h = harness(), commands = ['A', 'B'].map(value => h.command([{ fieldKey: 'invoiceNumber', action: 'edit', value }]));
  const results = await Promise.allSettled(commands.map(command => h.service.review(actor, h.state.bundle.id, command)));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1); assert.equal(h.audit.length, 1);
  const stale = h.command([{ fieldKey: 'invoiceNumber', action: 'confirm' }]); h.dbPolicy.updatedAt = new Date('2026-12-04T00:00:00Z');
  await assert.rejects(h.service.review(actor, h.state.bundle.id, stale));
  const before = structuredClone(h.state); h.fail();
  await assert.rejects(h.service.review(actor, h.state.bundle.id, h.command([{ fieldKey: 'invoiceNumber', action: 'edit', value: 'FAIL' }])));
  assert.deepEqual(h.state, before);
  await assert.rejects(h.service.detail({ ...actor, organizationId: randomUUID() }, h.state.bundle.id));
});

test('editing a proposed bundle invalidates proposal and exception; a new version cannot inherit confirmation', async () => {
  const h = harness(); h.state.bundle.proposedBy = admin.id; h.state.bundle.proposedAt = new Date(stamp);
  await h.service.review(admin, h.state.bundle.id, h.command([{ fieldKey: 'invoiceNumber', action: 'edit', value: 'NEW' }]));
  assert.equal(h.state.bundle.proposedBy, null); assert.equal(h.state.bundle.proposedAt, null);
  const version = fixture(); const confirmed = (await h.service.detail(actor, h.state.bundle.id)).smartReview!;
  assert.ok(confirmed.fields.some(f => f.confirmed)); assert.equal(buildSmartReview(version, policy, h.state.bundle.reviewLedger).fields.some(f => f.confirmed), false);
});

test('legacy missing originals has null rate and explicit source reading, nested legacy lines cannot override new scoped edits', () => {
  const bundle = fixture(), doc = bundle.documents[0]; doc.ocrPayload = null; doc.boundingBoxes = [{ ...doc.boundingBoxes[0], fieldKey: 'token_0' }];
  doc.editedFields = { lineItems: [{ lineNo: 1, quantity: 99 }], 'lineItems.1.quantity': 2 };
  const review = buildSmartReview(bundle, policy); assert.equal(review.correctionRate, null);
  assert.ok(review.fields.some(f => f.fieldKey === '$document' && f.required));
  assert.equal(documentEffectiveFields(doc)['lineItems.1.quantity'], 2);
});

test('eligibility separates machine ready from human proposal and cannot bypass risk, OCR, missing refs or clarification with exception', () => {
  const bundle = fixture(), ledger: ReviewLedger = {};
  const initial = buildSmartReview(bundle, policy);
  ledger.confirmations = Object.fromEntries(initial.fields.map(f => [f.id, { value: f.value, actorId: actor.id, at: stamp }]));
  const result = () => evaluateApproval(bundle, buildSmartReview(bundle, policy, ledger), ledger);
  assert.equal(result().normalAllowed, true); assert.equal(result().proposalKind, null);
  bundle.matchResult!.discrepancies = [{ code: 'TOTAL_AMOUNT_MISMATCH', field: 'totalVnd', withinTolerance: false }] as never;
  assert.equal(result().exceptionCandidate, true); assert.equal(result().exceptionAllowed, false);
  ledger.exception = { reason: 'Phụ lục đã xác minh', documentIds: [bundle.documents[0].id], messageIds: [], verifiedBy: admin.id, verifiedAt: stamp, policyRevision: revision };
  assert.equal(result().exceptionAllowed, true);
  bundle.matchResult!.fraudFindings = [{ code: 'BANK_MISMATCH' }] as never; assert.equal(result().ready, false); bundle.matchResult!.fraudFindings = [];
  bundle.grn = null; assert.equal(result().ready, false);
});

test('policy changes force re-evaluation and schema rejects empty review without explicit recheck', async () => {
  const h = harness(); h.dbPolicy.updatedAt = new Date('2026-12-04T00:00:00Z');
  assert.ok(projectSmartDetail(h.state, h.dbPolicy as never).eligibility!.blockers.some(b => b.code === 'stale_policy'));
  const command = { ...h.command([]), recheck: true };
  assert.equal(reviewCommandSchema.safeParse(h.command([])).success, false);
  await h.service.review(actor, h.state.bundle.id, command);
  assert.equal(h.state.bundle.reviewLedger!.evaluatedPolicyRevision, h.dbPolicy.updatedAt.toISOString());
});


test('twenty comparable fields produce 0%, 5%, 5%, 10%, 5% across confirmation, repeated edit and revert', () => {
  const bundle = fixture(), doc = bundle.documents[0];
  doc.ocrPayload = { ocrFields: { invoiceNumber: '001', invoiceSeries: 'A', issueDate: '2026-12-01', sellerTaxCode: '0100109106', sellerBankAccount: '001122', sellerName: 'An Phú', subtotalVnd: 100000, vatAmountVnd: 10000, totalVnd: 110000, poNumber: 'PO', grnNumber: 'GRN', currency: 'VND' },
    lineItems: [{ lineNo: 1, description: 'Giấy', unit: 'thùng', quantity: 1, unitPriceVnd: 100000, vatRate: 10, vatAmountVnd: 10000, lineTotalVnd: 100000 }, { lineNo: 2, description: 'Phụ kiện' }] };
  const ledger: ReviewLedger = { confirmations: {} };
  for (const f of buildSmartReview(bundle, policy).fields.slice(0, 3)) ledger.confirmations![f.id] = { value: f.value, actorId: actor.id, at: stamp };
  const rate = () => buildSmartReview(bundle, policy, ledger);
  assert.equal(rate().comparableCount, 20); assert.equal(rate().correctionRate, 0);
  doc.editedFields = { 'lineItems.1.unitPriceVnd': 102000 }; assert.equal(rate().correctionRate, .05);
  doc.editedFields['lineItems.1.unitPriceVnd'] = 103000; assert.equal(rate().correctionRate, .05);
  doc.editedFields.invoiceNumber = '002'; assert.equal(rate().correctionRate, .1);
  doc.editedFields['lineItems.1.unitPriceVnd'] = 100000; assert.equal(rate().correctionRate, .05);
});

test('exception verification is separate, Admin-only, and validates existing evidence before unlocking exception submission', async () => {
  const h = harness(), doc = h.state.documents[0];
  doc.docType = 'invoice_xml'; doc.xmlParsedFields = doc.ocrPayload!.ocrFields as never; doc.boundingBoxes = [];
  h.state.matchResult!.discrepancies = [{ code: 'TOTAL_AMOUNT_MISMATCH', field: 'totalVnd', withinTolerance: false }] as never;
  await h.service.review(actor, h.state.bundle.id, h.command([{ fieldKey: 'totalVnd', action: 'confirm' }]));
  const input = { expectedUpdatedAt: h.state.bundle.updatedAt.toISOString(), expectedPolicyRevision: h.dbPolicy.updatedAt.toISOString(), reason: 'Theo căn cứ đã xác minh', documentIds: [doc.id], messageIds: [] };
  await assert.rejects(h.service.verifyException(actor, h.state.bundle.id, input));
  await assert.rejects(h.service.verifyException(admin, h.state.bundle.id, { ...input, documentIds: [randomUUID()] }));
  assert.equal((await h.service.detail(actor, h.state.bundle.id)).eligibility!.exceptionAllowed, false);
  const result = await h.service.verifyException(admin, h.state.bundle.id, input);
  assert.equal(result.eligibility!.exceptionAllowed, true); assert.equal(result.eligibility!.normalAllowed, false);
  assert.equal(h.audit.length, 2);
});
