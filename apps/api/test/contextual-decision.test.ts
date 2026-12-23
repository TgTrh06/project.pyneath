import { ReconciliationService } from '../src/modules/reconciliation/application/reconciliation.service';
import { contextualCommandSchema, findingKey, riskFingerprint, type ContextualCommand } from '@pyneath/contracts';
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
  const contextual = new ReconciliationService(repository, {} as never, {} as never, agent, {} as never, transactions, {now: () => new Date('2026-12-03T00:00:00Z')});
  return { contextual, dto, state, dbPolicy, service, command, audit, evaluations: () => evaluations, fail: () => { fail = true; } };
}


function contextualCommand(h: ReturnType<typeof harness>, action: ContextualCommand['action']): ContextualCommand {
  return { action, reason: 'Cần kiểm tra lại căn cứ tài khoản', operationId: randomUUID(), documentIds: [],
    expectedUpdatedAt: h.state.bundle.updatedAt.toISOString(), expectedPolicyRevision: revision };
}
test('internal return clears proposal and blocks approval until resolved, retaining audit and original', async () => {
  const h = harness(), original = structuredClone(h.state.documents);
  h.state.bundle.proposedBy = actor.id;
  const c = contextualCommand(h, 'return');
  await h.contextual.contextualCommand(admin, h.state.bundle.id, c);
  assert.equal(h.state.bundle.proposedBy, null);
  assert.ok((await h.service.detail(actor,h.state.bundle.id)).eligibility!.blockers.some(b => b.code === 'internal_return'));
  await h.contextual.contextualCommand(admin, h.state.bundle.id, c);
  assert.equal(h.audit.length,1);
  await assert.rejects(h.contextual.contextualCommand(admin,h.state.bundle.id,{...c, reason:'Changed command content'}));
  await h.contextual.contextualCommand(actor,h.state.bundle.id,contextualCommand(h,'resolve_return'));
  assert.equal(h.state.bundle.reviewLedger!.contextual?.returned,null);
  assert.deepEqual(h.state.documents,original);
  assert.equal(h.audit.length,2);
});
test('contextual writes reject foreign tenant, vendor, accountant conclusion and stale revision', async () => {
  const h = harness();
  for (const user of [{...admin,organizationId:randomUUID()}, {...actor,role:'vendor'} as AccountIdentity,actor])
    await assert.rejects(h.contextual.contextualCommand(user,h.state.bundle.id,contextualCommand(h,'return')));
  await assert.rejects(h.contextual.contextualCommand(admin,h.state.bundle.id,{...contextualCommand(h,'request_risk'),expectedUpdatedAt:revision}));
  await assert.rejects(h.contextual.contextualCommand(admin,h.state.bundle.id,{...contextualCommand(h,'request_risk'),expectedPolicyRevision:stamp}));
  assert.equal(h.audit.length,0);
});
test('risk conclusion requires owned evidence, separate re-evaluation and current fingerprint', async () => {
  const h=harness();
  const flag={code:'BANK_ACCOUNT_CHANGED',severity:'critical', message:'Bank differs'} as never;
  h.state.matchResult!.fraudFindings=[flag]; h.state.bundle.status='fraud_flagged';
  const c={...contextualCommand(h,'conclude_risk'),findingKey:findingKey(flag),conclusion:'cleared' as const,documentIds:[h.state.documents[0].id]};
  await assert.rejects(h.contextual.contextualCommand(actor,h.state.bundle.id,c));
  await assert.rejects(h.contextual.contextualCommand(admin,h.state.bundle.id,{...c,documentIds:[randomUUID()]}));
  await h.contextual.contextualCommand(admin,h.state.bundle.id,c);
  let dto=await h.service.detail(actor,h.state.bundle.id);
  assert.ok(dto.eligibility!.blockers.some(b=>b.code==='reevaluation'));
  assert.equal(dto.eligibility!.blockers.some(b=>b.code==='risk'),false);
  h.state.documents[0].editedFields={bankAccount:'new account'};
  dto=await h.service.detail(actor,h.state.bundle.id);
  assert.ok(dto.eligibility!.blockers.some(b=>b.code==='risk'));
  assert.equal(h.audit.length,1);
});
test('risk fingerprint changes with policy, document evidence, version and reference data',()=>{
 const b=fixture(), fingerprint=riskFingerprint(b,revision);
 assert.notEqual(fingerprint,riskFingerprint(b,stamp));
 for(const mutate of [(d:ReconciliationBundleDetail)=>{d.version++},(d:ReconciliationBundleDetail)=>{d.documents[0].editedFields={totalVnd:2}},(d:ReconciliationBundleDetail)=>{d.grn=null}]) {
   const d=structuredClone(b);mutate(d);assert.notEqual(fingerprint,riskFingerprint(d,revision));
 }
});
test('command validation refuses empty reason and incomplete conclusions',()=>{
 const h=harness();assert.equal(contextualCommandSchema.safeParse({...contextualCommand(h,'return'),reason:'  '}).success,false);
 assert.equal(contextualCommandSchema.safeParse({...contextualCommand(h,'conclude_risk'),conclusion:'cleared'}).success,false);
});


test('an unchanged empty edit map keeps risk verification valid across re-evaluation',()=>{
 const b=fixture();const expected=riskFingerprint(b,revision);b.documents[0].editedFields={};
 assert.equal(riskFingerprint(b,revision),expected);
});

test('risk verification survives database document ordering changes but not changed evidence',()=>{
 const b=fixture();b.documents.push({...structuredClone(b.documents[0]),id:randomUUID()});
 const original=riskFingerprint(b,revision);b.documents.reverse();assert.equal(riskFingerprint(b,revision),original);
 b.documents[0].editedFields={invoiceNumber:'changed'};assert.notEqual(riskFingerprint(b,revision),original);
});


test('risk verification accepts resolved shared evidence messages and rejects unowned or open messages',async()=>{
 const h=harness(),threadId=randomUUID(),messageId=randomUUID();
 const flag={code:'BANK_ACCOUNT_CHANGED',severity:'critical',message:'Bank differs'} as never;
 h.state.matchResult!.fraudFindings=[flag];h.state.bundle.status='fraud_flagged';
 h.state.clarifications=[{id:threadId,bundleId:h.state.bundle.id,organizationId:org,subject:'Shared evidence',status:'open',createdBy:actor.id,invoiceLineItemId:null,createdAt:new Date(stamp),updatedAt:new Date(stamp),messages:[{id:messageId,threadId,organizationId:org,authorId:actor.id,authorRole:'vendor',body:'Bằng chứng đã gửi',isAiDraft:false,createdAt:new Date(stamp)}]}];
 const command={...contextualCommand(h,'conclude_risk'),findingKey:findingKey(flag),conclusion:'cleared' as const,messageIds:[messageId]};
 await assert.rejects(h.contextual.contextualCommand(admin,h.state.bundle.id,command));
 h.state.clarifications[0].status='resolved';
 await assert.rejects(h.contextual.contextualCommand(admin,h.state.bundle.id,{...command,messageIds:[randomUUID()]}));
 await h.contextual.contextualCommand(admin,h.state.bundle.id,command);
 const dto=await h.service.detail(actor,h.state.bundle.id);
 assert.equal(dto.eligibility!.blockers.some(b=>b.code==='risk'),false);assert.ok(dto.eligibility!.blockers.some(b=>b.code==='reevaluation'));
 assert.deepEqual(h.state.bundle.reviewLedger!.contextual!.verifications[0].messageIds,[messageId]);
 h.state.clarifications[0].messages[0].body='Căn cứ đã thay đổi';
 assert.equal((await h.service.detail(actor,h.state.bundle.id)).eligibility!.blockers.some(b=>b.code==='risk'),true);
});
