import { SmartReviewService } from '../src/modules/reconciliation/application/smart-review.service';
import { DrizzleReconciliationRepository } from '../src/modules/reconciliation/infrastructure/reconciliation.repository';
import { transactionsFor } from './helpers/module-fixtures';
import type { AgentClientPort } from '../src/modules/reconciliation/application/reconciliation.ports';
import { randomUUID } from 'node:crypto';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import { readApiConfig } from '../src/platform/config/api-config';
import type { DatabaseService } from '../src/platform/database/database.service';
import { auditEvents } from '../src/modules/reconciliation/infrastructure/reconciliation.schema';
import { verifyAuditEventChain } from '../src/modules/reconciliation/domain/hash-chain';
import { createReconciliation, createShowcase } from './helpers/module-fixtures';

test('PostgreSQL reconciliation lifecycle, hash-chain FOR UPDATE & tamper detection', { skip: !process.env.PYNEATH_TEST_DATABASE_URL }, async t => {
  const tempDir = await mkdtemp(join(tmpdir(), 'pyneath-pg-recon-'));
  t.after(() => rm(tempDir, { recursive: true, force: true }));

  const schema = `recon_test_${randomBytes(8).toString('hex')}`;
  const setup = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 1 });
  let pool: Pool | undefined;
  try {
    await setup.query(`CREATE SCHEMA "${schema}"`);
    await setup.query(`SET search_path TO "${schema}"`);
    const migrations = resolve(__dirname, '../../drizzle');
    for (const name of readdirSync(migrations).filter(name => /^\d+.*\.sql$/.test(name)).sort()) {
      await setup.query(readFileSync(resolve(migrations, name), 'utf8').replaceAll('"public"', `"${schema}"`));
    }
    pool = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 2, options: `-c search_path=${schema}` });
    const db = drizzle(pool);
    const database = { db } as unknown as DatabaseService;
    const config = readApiConfig({
      LOCAL_STORAGE_DIR: tempDir,
      API_AGENT_SERVICE_URL: 'http://127.0.0.1:59999',
    });

    const showcase = createShowcase(database, config);
    const recon = createReconciliation(database, config);

    const evalOrg = await showcase.createEvaluationOrg();
    assert.equal(evalOrg.accounts.length, 3);
    const adminAcc = evalOrg.accounts.find(a => a.role === 'admin')!;
    const accAcc = evalOrg.accounts.find(a => a.role === 'accountant')!;
    const vendorAcc = evalOrg.accounts.find(a => a.role === 'vendor')!;

    const adminIdentity = {
      id: randomBytes(16).toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-4$3-8$4-$5').slice(0, 36),
      email: adminAcc.email,
      fullName: adminAcc.fullName,
      role: 'admin' as const,
      organizationId: evalOrg.organizationId,
      organizationName: evalOrg.organizationName,
      vendorId: null,
    };
    const { users } = await import('../src/modules/identity/infrastructure/identity.schema');
    const orgUsers = await db.select().from(users).where(eq(users.organizationId, evalOrg.organizationId));
    const dbAdmin = orgUsers.find(u => u.role === 'admin')!;
    const dbAcc = orgUsers.find(u => u.role === 'accountant')!;
    const dbVendor = orgUsers.find(u => u.role === 'vendor')!;
    assert.ok(dbAdmin && dbAcc && dbVendor);

    const actorAdmin = { ...adminIdentity, id: dbAdmin.id };
    const actorAcc = { ...adminIdentity, id: dbAcc.id, email: accAcc.email, role: 'accountant' as const };
    const actorVendor = {
      ...adminIdentity,
      id: dbVendor.id,
      email: vendorAcc.email,
      role: 'vendor' as const,
      vendorId: dbVendor.vendorId,
    };

    const xml = `<?xml version="1.0" encoding="UTF-8"?><HDon><DLHDon><TTChung><KHHDon>1C26TAA</KHHDon><SHDon>INV-PG-001</SHDon><NLap>2026-12-10</NLap><DVTTe>VND</DVTTe></TTChung><NDHDon><NBan><Ten>NCC Thông Xanh</Ten><MST>0100109106</MST><STKNHang>19034567890011</STKNHang></NBan><DSHHDVu><HHDVu><STT>1</STT><THHDVu>Giấy in A4</THHDVu><DVTinh>thùng</DVTinh><SLuong>10</SLuong><DGia>450000</DGia><TSuat>10%</TSuat><ThTien>4500000</ThTien><TThue>450000</TThue></HHDVu></DSHHDVu><TToan><TgTCThue>4500000</TgTCThue><TgTThue>450000</TgTThue><TgTTTBSo>4950000</TgTTTBSo></TToan></NDHDon></DLHDon><DSCKS><NBan><Signature><SignatureValue>SIG</SignatureValue></Signature></NBan></DSCKS></HDon>`;

    const [created] = await recon.createBundles(actorVendor, {
      files: [{ originalname: 'INV-PG-001.xml', mimetype: 'application/xml', buffer: Buffer.from(xml) }],
    });
    assert.equal(created.status, 'proposed_approval');

    // Real PG row locks: two reviews evaluate the same revision; exactly one commits.
    const repository = new DrizzleReconciliationRepository(transactionsFor(database));
    const current = (await repository.getBundleDetail(created.id))!;
    const policy = await repository.ensureDefaultTolerancePolicy(evalOrg.organizationId);
    const lineIds = current.lineItems.map(line => line.id);
    const originalDocument = structuredClone(current.documents[0]);
    let evaluations = 0, release!: () => void;
    const barrier = new Promise<void>(resolve => { release = resolve; });
    const evaluator = { evaluateBundle: async () => { evaluations++; if (evaluations === 2) release(); await barrier; return { ...current.matchResult!, recommendedStatus: 'proposed_approval', riskLevel: 'low' }; } } as unknown as AgentClientPort;
    const review = new SmartReviewService(repository, evaluator, transactionsFor(database), { now: () => new Date() });
    const commands = ['INV-PG-EDIT-A', 'INV-PG-EDIT-B'].map(value => ({ documentId: current.documents[0].id, expectedUpdatedAt: current.bundle.updatedAt.toISOString(), expectedPolicyRevision: policy.updatedAt.toISOString(), operationId: randomUUID(), group: false, items: [{ fieldKey: 'invoiceNumber', action: 'edit' as const, value }] }));
    const reviews = await Promise.allSettled(commands.map(command => review.review(actorAcc, created.id, command)));
    assert.equal(reviews.filter(result => result.status === 'fulfilled').length, 1);
    const winner = reviews.findIndex(result => result.status === 'fulfilled');
    await review.review(actorAcc, created.id, commands[winner]);
    assert.equal(evaluations, 2);
    const durable = (await repository.getBundleDetail(created.id))!;
    assert.deepEqual(durable.lineItems.map(line => line.id), lineIds);
    assert.deepEqual(durable.documents[0].ocrPayload, originalDocument.ocrPayload);
    assert.deepEqual(durable.documents[0].xmlParsedFields, originalDocument.xmlParsedFields);
    assert.deepEqual(durable.documents[0].boundingBoxes, originalDocument.boundingBoxes);
    assert.equal(Object.keys(durable.bundle.reviewLedger!.operations!).length, 1);
    assert.equal((await repository.listAuditEvents(evalOrg.organizationId, 'asc')).filter(e => e.action === 'OCR_REVIEW_RECORDED').length, 1);

    // Contextual commands are atomic and idempotent under the same row lock.
    const returnCommand = { action: 'return' as const, reason: 'Kiểm tra lại căn cứ trước khi trình', operationId: randomUUID(), documentIds: [],
      expectedUpdatedAt: durable.bundle.updatedAt.toISOString(), expectedPolicyRevision: policy.updatedAt.toISOString() };
    const returned = await Promise.allSettled([recon.contextualCommand(actorAdmin,created.id,returnCommand), recon.contextualCommand(actorAdmin,created.id,returnCommand)]);
    assert.equal(returned.filter(r => r.status === 'fulfilled').length,2);
    assert.equal((await repository.listAuditEvents(evalOrg.organizationId,'asc')).filter(e => e.action === 'CONTEXTUAL_RETURN').length,1);
    let returnedDetail = await recon.getBundleDetail(actorAcc,created.id);
    assert.ok(returnedDetail.eligibility!.blockers.some(b => b.code === 'internal_return'));
    const vendorDetail = await recon.getBundleDetail(actorVendor,created.id);
    assert.equal(vendorDetail.contextual,undefined);
    assert.equal(vendorDetail.decisionReason,null);
    assert.equal(vendorDetail.matchResult!.fraudFindings.length,0);
    await recon.contextualCommand(actorAcc,created.id,{...returnCommand,action:'resolve_return',operationId:randomUUID(),expectedUpdatedAt:returnedDetail.updatedAt});

    // Race two valid final decisions without relying on exception-verification fixtures.
    const decisions = await Promise.allSettled([
      recon.decideBundle(actorAdmin, created.id, { decision: 'reject', reason: 'Return source document', publicReason: 'Nội dung được chia sẻ với nhà cung cấp' }),
      recon.decideBundle(actorAdmin, created.id, { decision: 'reject', reason: 'Concurrent decision', publicReason: 'Nội dung được chia sẻ với nhà cung cấp' }),
    ]);
    assert.equal(decisions.filter(result => result.status === 'fulfilled').length, 1);
    const failed = decisions.find(result => result.status === 'rejected');
    assert.equal(failed?.reason.code, 'STATE_CONFLICT');
    const events = await recon.listAuditEvents(actorAdmin);
    assert.equal(events.filter(event => event.action === 'CHECKER_DECISION').length, 1);

    const published = await recon.getBundleDetail(actorVendor,created.id);
    assert.equal(published.decisionReason, 'Nội dung được chia sẻ với nhà cung cấp');
    assert.equal(published.contextual,undefined);
    const decided = await recon.getBundleDetail(actorAdmin,created.id);
    const revoke = { reason: 'Điều chỉnh lại quyết định nội bộ', expectedUpdatedAt: decided.updatedAt, operationId: randomUUID() };
    const revocations = await Promise.allSettled([recon.revokeDecision(actorAdmin,created.id,revoke), recon.revokeDecision(actorAdmin,created.id,{...revoke,operationId:randomUUID()})]);
    assert.equal(revocations.filter(r => r.status === 'fulfilled').length,1);
    const replacement = revocations.find(r => r.status === 'fulfilled')! as PromiseFulfilledResult<Awaited<ReturnType<typeof recon.revokeDecision>>>;
    assert.equal(replacement.value.parentBundleId,created.id);
    assert.equal(replacement.value.version,2);
    assert.equal(replacement.value.decidedBy,null);
    assert.equal(replacement.value.proposedBy,null);
    assert.ok(replacement.value.eligibility!.blockers.some(b => b.code === 'reevaluation'));
    assert.notEqual(replacement.value.documents[0].id,originalDocument.id);
    assert.deepEqual(replacement.value.documents[0].xmlParsedFields,originalDocument.xmlParsedFields);
    assert.equal((await recon.getBundleDetail(actorAdmin,created.id)).status,'rejected');
    assert.equal((await repository.listAuditEvents(evalOrg.organizationId,'asc')).filter(e => e.action==='DECISION_REVOKED').length,1);

    const chainOk = await recon.verifyAuditChain(actorAdmin);
    assert.equal(chainOk.valid, true);
    assert.ok(chainOk.checkedCount >= 2);

    // Tamper one audit row in DB and verify chain catches it
    await db.update(auditEvents).set({ action: 'FORGED' }).where(eq(auditEvents.seq, 2));
    const eventsAfterTamper = await recon.listAuditEvents(actorAdmin);
    const ascEvents = [...eventsAfterTamper].sort((a, b) => a.seq - b.seq);
    const chainTampered = verifyAuditEventChain(ascEvents);
    assert.equal(chainTampered.valid, false);
    assert.equal(chainTampered.brokenAtSeq, 2);
  } finally {
    await pool?.end();
    await setup.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await setup.end();
  }
});
