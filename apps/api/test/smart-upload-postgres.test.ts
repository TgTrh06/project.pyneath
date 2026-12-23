import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { storeUploadObject } from '../src/modules/reconciliation/application/upload-object';
import type { UploadObjectRecord } from '../src/modules/reconciliation/application/smart-upload.types';
import { ReconciliationService } from '../src/modules/reconciliation/application/reconciliation.service';
import { InMemoryReconciliationEvents } from '../src/modules/reconciliation/infrastructure/reconciliation-events';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import type { UploadGroup } from '@pyneath/contracts';
import { readApiConfig } from '../src/platform/config/api-config';
import { DatabaseService } from '../src/platform/database/database.service';
import { users } from '../src/modules/identity/infrastructure/identity.schema';
import { DrizzleAccountRepository } from '../src/modules/identity/infrastructure/account.repository';
import { DrizzleReconciliationRepository } from '../src/modules/reconciliation/infrastructure/reconciliation.repository';
import { DrizzleSmartUploadRepository } from '../src/modules/reconciliation/infrastructure/smart-upload.repository';
import { HybridDocumentStorage } from '../src/modules/reconciliation/infrastructure/document-storage';
import { HttpReconciliationAgentClient } from '../src/modules/reconciliation/infrastructure/agent-client';
import { SafeAdmZipExtractor } from '../src/modules/reconciliation/infrastructure/zip-extractor';
import { SmartUploadService, draftTimes, previewValid } from '../src/modules/reconciliation/application/smart-upload.service';
import { EvidenceService } from '../src/modules/reconciliation/application/evidence.service';
import { reconciliationBundles,goodsReceiptNotes } from '../src/modules/reconciliation/infrastructure/reconciliation.schema';
import { createShowcase, transactionsFor } from './helpers/module-fixtures';
test('draft time boundaries use absolute server time', () => {
  const edit = new Date('2026-04-01T09:00:00Z');
  assert.equal(draftTimes(new Date('2026-04-06T08:59:59.999Z'), edit).expiringSoon, false);
  assert.equal(draftTimes(new Date('2026-04-06T09:00:00Z'), edit).expiringSoon, true);
  assert.equal(draftTimes(new Date('2026-04-08T09:00:00Z'), edit).expired, true);
});
test('PostgreSQL Smart Upload lifecycle, concurrency, recovery, evidence and selective reuse', { skip: !process.env.PYNEATH_TEST_DATABASE_URL }, async (t) => {
  const schema = `upload_test_${randomUUID().replaceAll('-', '')}`;
  const setup = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 1 });
  const root = await mkdtemp(join(tmpdir(), 'pyneath-upload-'));
  let pool: Pool | undefined;
  try {
    await setup.query(`CREATE SCHEMA "${schema}"`);
    await setup.query(`SET search_path TO "${schema}"`);
    const migrations = resolve(__dirname, '../../drizzle');
    for (const name of readdirSync(migrations).filter(n => /^\d+.*\.sql$/.test(n)).sort())
      await setup.query(readFileSync(resolve(migrations, name), 'utf8').replaceAll('"public"', `"${schema}"`));
    // Two connections expose accidental queries outside a held transaction.
    pool = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 2, options: `-c search_path=${schema} -c statement_timeout=10000` });
    const db = drizzle(pool), database = { db } as unknown as DatabaseService;
    const transactions = transactionsFor(database);
    const config = readApiConfig({ LOCAL_STORAGE_DIR: root, API_AGENT_SERVICE_URL: 'http://127.0.0.1:59999', API_AGENT_TIMEOUT_MS: '500' });
    const showcase = createShowcase(database, config);
    const org = await showcase.createEvaluationOrg();
    const accounts = new DrizzleAccountRepository(transactions);
    const identities = await accounts.listAccountsByIds((await db.select().from(users).where(eq(users.organizationId, org.organizationId))).map(a => a.id));
    const vendor = identities.find(a => a.role === 'vendor')!, admin = identities.find(a => a.role === 'admin')!;
    const repository = new DrizzleReconciliationRepository(transactions), drafts = new DrizzleSmartUploadRepository(transactions);
    const storage = new HybridDocumentStorage(config), agent = new HttpReconciliationAgentClient(config), zip = new SafeAdmZipExtractor();
    let now = new Date(), failExtraction = false, failEvaluation = false;
    let afterEvaluation:(()=>Promise<void>)|null=null;
    const adapter = {
      ...agent, extractDocument: (input: Parameters<typeof agent.extractDocument>[0]) => {
        if (failExtraction)
          return Promise.reject(new Error('extract unavailable'));
        return agent.extractDocument(input);
      }, evaluateBundle: async (input: Parameters<typeof agent.evaluateBundle>[0]) => {
        if (failEvaluation)
          return Promise.reject(new Error('evaluate unavailable'));
        const result=await agent.evaluateBundle(input);if(afterEvaluation){const mutate=afterEvaluation;afterEvaluation=null;await mutate();}return result;
      }, getShowcaseScenarios: () => agent.getShowcaseScenarios(), downloadShowcaseFile: agent.downloadShowcaseFile.bind(agent)
    };
    const clock = { now: () => now };
    const recon = new ReconciliationService(repository, storage, zip, adapter, new InMemoryReconciliationEvents(), transactions, clock);
    const service = new SmartUploadService(drafts, repository, storage, adapter, zip, recon, transactions, accounts, clock);
    const evidence = new EvidenceService(drafts, repository, storage, recon, transactions, clock);
    const xml = (number: string) => Buffer.from(`<HDon><DLHDon><TTChung><SHDon>${number}</SHDon><KHHDon>A</KHHDon><DVTTe>VND</DVTTe></TTChung><NDHDon><NBan><MST>0100109106</MST></NBan><DSHHDVu><HHDVu><STT>1</STT><THHDVu>Giấy in A4</THHDVu><DVTinh>thùng</DVTinh><SLuong>10</SLuong><DGia>450000</DGia><ThTien>4500000</ThTien></HHDVu></DSHHDVu><TToan><TgTCThue>4500000</TgTCThue><TgTThue>450000</TgTThue><TgTTTBSo>4950000</TgTTTBSo></TToan></NDHDon></DLHDon></HDon>`);
    const file = (n: string) => ({ originalname: `${n}.xml`, mimetype: 'application/xml', buffer: xml(n) });
    const groups = (d: Awaited<ReturnType<typeof service.detail>>): UploadGroup[] => d.groups.map(({ errors: _errors, job: _job, ...g }) => g);
    const newDraft = async (numbers: string[]) => {
      const d = await service.create(vendor, { mode: 'automatic' });
      return service.addFiles(vendor, d.id, d.revision, numbers.map(file));
    };
    await t.test('valid content changes alone extend TTL; preview expires at exactly 30 minutes', async () => {
      let d = await newDraft(['TIME']);
      const expiry = d.expiresAt, lastEdit = d.updatedAt;
      now = new Date(now.getTime() + 86400000);
      d = await service.update(vendor, d.id, { expectedRevision: d.revision, groups: groups(d) });
      assert.equal(d.expiresAt, expiry);
      assert.equal(d.updatedAt, lastEdit);
      d = await service.preview(vendor, d.id, d.revision);
      assert.equal(d.expiresAt, expiry);
      const raw = (await drafts.draft(d.id))!;
      assert.equal(previewValid(raw, new Date(Date.parse(d.previewExpiresAt!) - 1)), true);
      now = new Date(d.previewExpiresAt!);
      await assert.rejects(service.confirm(vendor, d.id, { expectedRevision: d.revision, operationId: randomUUID(), groupIds: [d.groups[0].id] }));
      assert.equal((await service.detail(vendor, d.id)).files.length, 1);
      d = await service.update(vendor, d.id, { expectedRevision: d.revision, groups: groups(d).map(g => ({ ...g, label: 'Đổi tên hợp lệ' })) });
      assert.equal(Date.parse(d.expiresAt), now.getTime() + 7 * 86400000);
      assert.equal(d.previewExpiresAt, null);
    });
    await t.test('concurrent uploads adopt exactly one revision; stale files stay quarantined', async () => {
      const d = await service.create(vendor, { mode: 'automatic' });
      const results = await Promise.allSettled(['RACE-A', 'RACE-B'].map(n => service.addFiles(vendor, d.id, d.revision, [file(n)])));
      assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
      const current = await service.detail(vendor, d.id);
      assert.equal(current.files.length, 1);
      assert.equal(current.revision, d.revision + 1);
      await assert.rejects(service.detail({ ...vendor, id: admin.id }, d.id));
      await assert.rejects(service.objectContent({ ...vendor, vendorId: randomUUID() }, current.files[0].id));
    });
    let partialId = '', acceptedId = '', acceptedObject = '', orphanObject = '';
    await t.test('partial confirmation persists per-group receipts and rejects duplicate/changed commands', async () => {
      let d = await newDraft(['PART-A', 'PART-B']);
      d = await service.addFiles(vendor, d.id, d.revision, [{ originalname: 'DN-unassigned.pdf', mimetype: 'application/pdf', buffer: Buffer.from('unpaired proof') }]);
      assert.ok(d.unassignedFileIds.length);
      orphanObject = d.unassignedFileIds[0];
      const command = { expectedRevision: d.revision, operationId: randomUUID(), groupIds: [d.groups[0].id] };
      await service.preview(vendor, d.id, d.revision);
      const results = await Promise.all([service.confirm(vendor, d.id, command), service.confirm(vendor, d.id, command)]);
      assert.equal(results[0].jobs[0].id, results[1].jobs[0].id);
      await assert.rejects(service.confirm(vendor, d.id, { ...command, groupIds: [d.groups[1].id] }));
      await assert.rejects(service.confirm(vendor, d.id, { ...command, operationId: randomUUID() }));
      await Promise.all([service.work(), service.work()]);
      d = await service.detail(vendor, d.id);
      assert.equal(d.jobs.length, 1);
      assert.equal(d.jobs[0].state, 'accepted');
      acceptedId = d.jobs[0].bundleId!;
      partialId = d.id;
      acceptedObject = d.groups[0].fileIds[0];
      assert.equal(d.groups.filter(g => !g.job).length, 1);
      const count = await db.select().from(reconciliationBundles).where(eq(reconciliationBundles.id, acceptedId));
      assert.equal(count.length, 1);
      assert.equal((await service.confirm(vendor, d.id, command)).jobs[0].bundleId, acceptedId);
    });
    await t.test('HTTP validation and PostgreSQL preserve draft content semantics', async httpTest => {
      const { Test } = await import('@nestjs/testing');
      const { AppModule } = await import('../src/app.module');
      const { API_CONFIG } = await import('../src/platform/config/api-config');
      const { configureHttp } = await import('../src/platform/http/configure-http');
      const { SmartUploadWorker } = await import('../src/modules/reconciliation/infrastructure/smart-upload.worker');
      const module = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(API_CONFIG).useValue(config)
        .overrideProvider(DatabaseService).useValue(database)
        .overrideProvider(SmartUploadService).useValue(service)
        .overrideProvider(EvidenceService).useValue(evidence)
        // Drive the real durable worker explicitly so HTTP assertions do not race its timer.
        .overrideProvider(SmartUploadWorker).useValue({})
        .compile();
      const app = module.createNestApplication<NestExpressApplication>({ logger: false, bodyParser: false });
      configureHttp(app, config);
      await app.init();
      try {
        const server = app.getHttpServer(), credentials = org.accounts.find(a => a.role === 'vendor')!;
        const client = request.agent(server);
        const session = await client.get('/api/v1/auth/session').expect(200);
        const login = await client.post('/api/v1/auth/login').set('Origin', config.API_WEB_ORIGIN)
          .set('X-XSRF-TOKEN', session.body.csrfToken).send({ email: credentials.email, password: credentials.password }).expect(200);
        const bearer = `Bearer ${login.body.bearerToken}`;
        await request(server).get('/api/v1/reconciliation/upload-drafts').expect(401);
        const endpoint = (id: string) => `/api/v1/reconciliation/upload-drafts/${id}`;
        const read = async (id: string) => (await request(server).get(endpoint(id)).set('Authorization', bearer).expect(200)).body.draft as Awaited<ReturnType<typeof service.detail>>;
        const patch = (d: Awaited<ReturnType<typeof service.detail>>, nextGroups: UploadGroup[]) =>
          request(server).patch(endpoint(d.id)).set('Authorization', bearer).send({ expectedRevision: d.revision, groups: nextGroups });
        const upload = async (numbers: string[]) => {
          const created = await request(server).post('/api/v1/reconciliation/upload-drafts').set('Authorization', bearer).send({ mode: 'automatic' }).expect(201);
          const d = created.body.draft;
          let multipart = request(server).post(endpoint(d.id) + '/files').set('Authorization', bearer).field('expectedRevision', String(d.revision));
          for (const number of numbers) multipart = multipart.attach('files', xml(number), { filename: number + '.xml', contentType: 'application/xml' });
          return (await multipart.expect(201)).body.draft as Awaited<ReturnType<typeof service.detail>>;
        };
        const preview = async (d: Awaited<ReturnType<typeof service.detail>>) =>
          (await request(server).post(endpoint(d.id) + '/preview').set('Authorization', bearer).send({ expectedRevision: d.revision }).expect(200)).body.draft as typeof d;
        const confirm = async (d: Awaited<ReturnType<typeof service.detail>>, groupId: string) =>
          request(server).post(endpoint(d.id) + '/confirm').set('Authorization', bearer).send({ expectedRevision: d.revision, groupIds: [groupId], operationId: randomUUID() }).expect(200);

        await httpTest.test('unchanged HTTP saves preserve revision, TTL and preview despite object key ordering', async () => {
          let d = await preview(await upload(['HTTP-NOOP']));
          const before = structuredClone(d);
          now = new Date(now.getTime() + 10 * 60000);
          const reordered = groups(d).map(g => Object.fromEntries(Object.entries(g).reverse()) as UploadGroup);
          d = (await patch(d, reordered).expect(200)).body.draft;
          for (const key of ['revision', 'expiresAt', 'updatedAt', 'previewExpiresAt'] as const) assert.equal(d[key], before[key]);
          d = (await patch(d, groups(d)).expect(200)).body.draft;
          for (const key of ['revision', 'expiresAt', 'updatedAt', 'previewExpiresAt'] as const) assert.equal(d[key], before[key]);
          d = (await patch(d, groups(d).map(g => ({ ...g, label: 'HTTP content changed' }))).expect(200)).body.draft;
          assert.equal(d.revision, before.revision + 1);
          assert.equal(Date.parse(d.expiresAt), now.getTime() + 7 * 86400000);
          assert.equal(d.previewExpiresAt, null);
          await patch(before, groups(before)).expect(409);
          assert.deepEqual(await read(d.id), d);
        });

        await httpTest.test('partial HTTP submission permits editing only remaining groups and rejects accepted-group changes', async () => {
          let d = await preview(await upload(['HTTP-PART-A', 'HTTP-PART-B']));
          const acceptedGroup = d.groups[0].id, remainingGroup = d.groups[1].id;
          await confirm(d, acceptedGroup); await service.work(); d = await read(d.id);
          assert.equal(d.jobs[0].state, 'accepted');
          const acceptedJob = structuredClone(d.jobs[0]);
          const acceptedSnapshot = await repository.getBundleDetail(acceptedJob.bundleId!);
          const before = structuredClone(d);
          now = new Date(now.getTime() + 5 * 60000);
          d = (await patch(d, groups(d)).expect(200)).body.draft;
          for (const key of ['revision', 'expiresAt', 'updatedAt', 'previewExpiresAt'] as const) assert.equal(d[key], before[key]);
          d = (await patch(d, groups(d).map(g => g.id === remainingGroup ? { ...g, label: 'HTTP-PART-B reviewed' } : g)).expect(200)).body.draft;
          assert.equal(d.revision, before.revision + 1);
          assert.equal(Date.parse(d.expiresAt), now.getTime() + 7 * 86400000);
          assert.equal(d.previewExpiresAt, null);
          assert.deepEqual(d.jobs, [acceptedJob]);
          assert.deepEqual(d.groups.find(g => g.id === acceptedGroup), before.groups.find(g => g.id === acceptedGroup));
          await patch(d, groups(d).map(g => g.id === acceptedGroup ? { ...g, label: 'Forbidden accepted edit' } : g)).expect(409);
          await patch(d, groups(d).filter(g => g.id !== acceptedGroup)).expect(409);
          const fileId = d.groups.find(g => g.id === acceptedGroup)!.fileIds[0];
          await patch(d, groups(d).map(g => ({ ...g, fileIds: g.id === acceptedGroup ? [] : [...g.fileIds, fileId] }))).expect(409);
          assert.deepEqual(await read(d.id), d);
          assert.deepEqual(await repository.getBundleDetail(acceptedJob.bundleId!), acceptedSnapshot);
          d = await preview(d); await confirm(d, remainingGroup); await service.work(); d = await read(d.id);
          assert.equal(d.jobs.length, 2);
          assert.ok(d.jobs.every(j => j.state === 'accepted'));
          assert.equal(d.jobs.find(j => j.groupId === acceptedGroup)!.bundleId, acceptedJob.bundleId);
          assert.notEqual(d.jobs.find(j => j.groupId === remainingGroup)!.bundleId, acceptedJob.bundleId);
        });
      } finally { await app.close(); }
    });

    await t.test('expired worker leases recover after restart; old lease cannot overwrite a receipt', async () => {
      let d = await newDraft(['LEASE']);
      d = await service.preview(vendor, d.id, d.revision);
      await service.confirm(vendor, d.id, { expectedRevision: d.revision, operationId: randomUUID(), groupIds: [d.groups[0].id] });
      const abandoned = (await drafts.claim(now, new Date(now.getTime() - 1), 'abandoned'))!;
      assert.equal(abandoned.state, 'processing');
      assert.equal(await service.work(), true);
      await drafts.heartbeat(abandoned.id, 'abandoned', new Date(now.getTime() + 999999));
      assert.equal((await drafts.job(abandoned.id))!.state, 'accepted');
      assert.equal((await drafts.job(abandoned.id))!.attempts, 2);
    });
    await t.test('failed extraction is kept, retry succeeds without extending draft lifetime', async () => {
      failExtraction = true;
      let d = await newDraft(['RETRY']);
      const expiry = d.expiresAt;
      assert.ok(d.groups[0].errors.length);
      failExtraction = false;
      d = await service.preview(vendor, d.id, d.revision);
      assert.equal(d.groups[0].errors.length, 0);
      assert.equal(d.expiresAt, expiry);
      await assert.rejects(service.update(vendor, d.id, { expectedRevision: d.revision, groups: groups(d).map(g => ({ ...g, fileIds: [randomUUID()] })) }));
    });
    await t.test('failed group can be corrected and retried, without changing accepted groups', async () => {
      let d = await newDraft(['FAIL-JOB']);
      d = await service.preview(vendor, d.id, d.revision);
      d = await service.confirm(vendor, d.id, { expectedRevision: d.revision, operationId: randomUUID(), groupIds: [d.groups[0].id] });
      failEvaluation = true;
      await service.work();
      failEvaluation = false;
      d = await service.detail(vendor, d.id);
      assert.equal(d.jobs[0].state, 'failed');
      d = await service.update(vendor, d.id, { expectedRevision: d.revision, groups: groups(d).map(g => ({ ...g, label: 'Đã kiểm tra lại' })) });
      await assert.rejects(service.retry(vendor, d.id, d.jobs[0].id, d.revision));
      d = await service.preview(vendor, d.id, d.revision);
      await service.retry(vendor, d.id, d.jobs[0].id, d.revision);
      await service.work();
      d = await service.detail(vendor, d.id);
      assert.equal(d.jobs[0].state, 'accepted');
      assert.equal(d.jobs[0].label, 'Đã kiểm tra lại');
      await assert.rejects(service.update(vendor, d.id, { expectedRevision: d.revision, groups: groups(d).map(g => ({ ...g, label: 'Đổi sau tiếp nhận' })) }));
    });
    let messageId = '', attachmentId = '';
    await t.test('evidence is shared within a thread, idempotent and never becomes source data', async () => {
      const thread = await recon.createClarificationThread(admin, acceptedId, { subject: 'Cần biên bản', body: 'Vui lòng bổ sung bằng chứng giao nhận', isAiDraft: false });
      const before = await recon.getBundleDetail(vendor, acceptedId);
      const uploaded = await evidence.upload(vendor, thread.id, [file('PROOF')]);
      attachmentId = uploaded.attachments[0].id;
      assert.equal((await evidence.list(admin, thread.id)).attachments.length, 0);
      await assert.rejects(service.objectContent({...vendor,vendorId:randomUUID()},attachmentId));
      await assert.rejects(service.objectContent(admin,attachmentId));
      const input = {
        body: 'Đính kèm bằng chứng', attachmentIds: [attachmentId], operationId: randomUUID(), resolve: false
      };
      await evidence.send(vendor, thread.id, input);
      await evidence.send(vendor, thread.id, input);
      const after = await recon.getBundleDetail(vendor, acceptedId);
      assert.equal(after.documents.length, before.documents.length);
      assert.deepEqual(after.matchResult, before.matchResult);
      assert.equal(after.clarifications[0].messages.filter(m => m.body === input.body).length, 1);
      assert.equal((await evidence.list(admin, thread.id)).attachments.length, 1);
      messageId = after.clarifications[0].messages.find(m => m.body === input.body)!.id;
      await assert.rejects(evidence.send(vendor, thread.id, { ...input, operationId: randomUUID(), resolve: true }));
      await assert.rejects(evidence.list({ ...vendor, vendorId: randomUUID() }, thread.id));
      await assert.rejects(service.objectContent({ ...vendor, organizationId: randomUUID() }, attachmentId));
      const activity = await service.activity(vendor, acceptedId);
      assert.equal(activity.waitingOn, 'company');
      assert.ok(activity.entries.some(e => e.id === messageId));
      assert.ok(!JSON.stringify(activity).includes('CONTEXTUAL_'));
    });
    await t.test('only selected owned source IDs survive into a freshly evaluated successor', async () => {
      const original = await recon.getBundleDetail(vendor, acceptedId);
      let d = await service.create(vendor, { mode: 'automatic', parentBundleId: acceptedId });
      await assert.rejects(service.update(vendor, d.id, { expectedRevision: d.revision, groups: groups(d).map(g => ({ ...g, retainedDocumentIds: [randomUUID()], reason: 'Thử quyền' })) }));
      d = await service.update(vendor, d.id, { expectedRevision: d.revision, groups: groups(d).map(g => ({ ...g, retainedDocumentIds: [original.documents[0].id], reason: 'Đối chiếu lại từ nguồn gốc' })) });
      d = await service.preview(vendor, d.id, d.revision);
      await service.confirm(vendor, d.id, { expectedRevision: d.revision, operationId: randomUUID(), groupIds: [d.groups[0].id] });
      await service.work();
      d = await service.detail(vendor, d.id);
      assert.equal(d.jobs[0].state, 'accepted');
      const next = await recon.getBundleDetail(admin, d.jobs[0].bundleId!);
      assert.equal(next.version, original.version + 1);
      assert.equal(next.proposedBy, null);
      assert.equal(next.decidedBy, null);
      assert.equal(next.documents[0].ocrPayload!.sourceDocumentId, original.documents[0].id);
      assert.equal((await recon.getBundleDetail(vendor, acceptedId)).replacementId, next.id);
      assert.equal((await recon.getBundleDetail(admin, acceptedId)).workflowState, 'completed');
      await assert.rejects(service.create(vendor, { mode: 'automatic', parentBundleId: acceptedId }));
      const diff = await service.versionDiff(admin, next.id);
      assert.equal(diff.sources[0].change, 'retained');
      await assert.rejects(service.versionDiff(vendor, next.id));
      assert.equal((await recon.getBundleDetail(vendor, acceptedId)).documents[0].id, original.documents[0].id);
    });
    await t.test('competing drafts create one successor; a finalized parent permits preparation but blocks submission', async () => {
      let start = await newDraft(['COMPETING']);
      start = await service.preview(vendor, start.id, start.revision);
      await service.confirm(vendor, start.id, { expectedRevision: start.revision, operationId: randomUUID(), groupIds: [start.groups[0].id] });
      await service.work();
      const sourceId = (await service.detail(vendor, start.id)).jobs[0].bundleId!, source = await recon.getBundleDetail(vendor, sourceId);
      const children = [];
      for (let i = 0; i < 2; i++) {
        let d = await service.create(vendor, { mode: 'automatic', parentBundleId: sourceId });
        d = await service.update(vendor, d.id, { expectedRevision: d.revision, groups: groups(d).map(g => ({ ...g, retainedDocumentIds: [source.documents[0].id], reason: 'Thay nguồn có kiểm soát' })) });
        d = await service.preview(vendor, d.id, d.revision);
        await service.confirm(vendor, d.id, { expectedRevision: d.revision, operationId: randomUUID(), groupIds: [d.groups[0].id] });
        children.push(d.id);
      }
      await Promise.all([service.work(), service.work()]);
      const results = (await Promise.all(children.map(id => service.detail(vendor, id)))).flatMap(d => d.jobs);
      assert.equal(results.filter(j => j.state === 'accepted').length, 1);
      assert.equal(results.filter(j => j.state === 'failed').length, 1);
      const currentId = results.find(j => j.state === 'accepted')!.bundleId!;
      await db.update(reconciliationBundles).set({
        status: 'approved', decidedAt: now, decidedBy: admin.id, updatedAt: now
      }).where(eq(reconciliationBundles.id, currentId));
      let d = await service.create(vendor, { mode: 'automatic', parentBundleId: currentId });
      const current = await recon.getBundleDetail(vendor, currentId);
      d = await service.update(vendor, d.id, { expectedRevision: d.revision, groups: groups(d).map(g => ({ ...g, retainedDocumentIds: [current.documents[0].id], reason: 'Chuẩn bị thay chứng từ' })) });
      d = await service.preview(vendor, d.id, d.revision);
      assert.ok(d.groups[0].errors.some(e => e.includes('Admin')));
      await assert.rejects(service.confirm(vendor, d.id, { expectedRevision: d.revision, operationId: randomUUID(), groupIds: [d.groups[0].id] }));
    });
    await t.test('manual internal linking validates vendor ownership and input limits', async () => {
      const pos = await recon.listPurchaseOrders(admin), grns = await recon.listGrns(admin);
      let d = await service.create(admin, { mode: 'manual' });
      const g: UploadGroup = {
        id: randomUUID(), label: 'Nhập thủ công', fileIds: [], vendorId: vendor.vendorId!, purchaseOrderId: pos.find(p => p.vendorId === vendor.vendorId)!.id, grnId: grns.find(g => g.vendorId === vendor.vendorId)!.id, parentBundleId: null, parentUpdatedAt: null, retainedDocumentIds: [], reason: ''
      };
      d = await service.update(admin, d.id, { expectedRevision: d.revision, groups: [g] });
      d = await service.addFiles(admin, d.id, d.revision, [file('MANUAL')]);
      assert.equal(d.groups.length, 1);
      assert.equal(d.groups[0].fileIds.length, 1);
      assert.equal(d.groups[0].errors.length, 0);
      await assert.rejects(service.update(admin, d.id, { expectedRevision: d.revision, groups: [{ ...groups(d)[0], vendorId: randomUUID() }] }));
      await assert.rejects(service.addFiles(admin, d.id, d.revision, [{ originalname: 'bad.exe', mimetype: 'application/octet-stream', buffer: Buffer.from('bad') }]));
      await assert.rejects(service.addFiles(admin, d.id, d.revision, Array.from({ length: 11 }, () => file('LIMIT'))));
      await assert.rejects(service.create(vendor, { mode: 'manual' }));
      const mixed = await service.addFiles(admin, d.id, d.revision, [file('MIXED'), { originalname: 'broken.zip', mimetype: 'application/zip', buffer: Buffer.from('invalid') }]);
      assert.equal(mixed.uploadErrors.length, 1);
      assert.equal(mixed.files.length, d.files.length + 1);
      assert.equal((await service.detail(admin, d.id)).revision, d.revision + 1);
    });
    await t.test('a reference changed during Agent evaluation cannot commit a stale accepted result',async()=>{
      const pos=await recon.listPurchaseOrders(admin),grns=await recon.listGrns(admin);const po=pos.find(p=>p.vendorId===vendor.vendorId)!,grn=grns.find(g=>g.purchaseOrderId===po.id)!;
      let d=await service.create(admin,{mode:'automatic'});d=await service.addFiles(admin,d.id,d.revision,[file('REFERENCE-RACE')]);
      d=await service.update(admin,d.id,{expectedRevision:d.revision,groups:groups(d).map(g=>({...g,purchaseOrderId:po.id,grnId:grn.id}))});d=await service.preview(admin,d.id,d.revision);
      d=await service.confirm(admin,d.id,{expectedRevision:d.revision,operationId:randomUUID(),groupIds:[d.groups[0].id]});
      afterEvaluation=async()=>{await db.update(goodsReceiptNotes).set({warehouse:'Changed during evaluation'}).where(eq(goodsReceiptNotes.id,grn.id));};
      await service.work();d=await service.detail(admin,d.id);assert.equal(d.jobs[0].state,'failed');const receipt=(await drafts.job(d.jobs[0].id))!;assert.equal(await repository.findBundleRawById(receipt.bundleId),undefined);
      await db.update(goodsReceiptNotes).set({warehouse:grn.warehouse}).where(eq(goodsReceiptNotes.id,grn.id));
      d=await service.preview(admin,d.id,d.revision);await service.retry(admin,d.id,d.jobs[0].id,d.revision);await service.work();assert.equal((await service.detail(admin,d.id)).jobs[0].state,'accepted');
    });

    let interrupted: UploadObjectRecord;
    await t.test('interrupted physical storage writes retain a known cleanup key', async () => {
      const failed = { planObject: storage.planObject.bind(storage), getObject: storage.getObject.bind(storage), putObject: async (input: Parameters<typeof storage.putObject>[0]) => {
          await storage.putObject(input);
          throw new Error('Interrupted before success was acknowledged');
        } };
      const bytes = Buffer.from('orphan bytes');
      interrupted = {
        id: randomUUID(), organizationId: admin.organizationId, ownerId: admin.id, draftId: null, bundleId: null, threadId: null, messageId: null, filename: 'interrupted.pdf', mimeType: 'application/pdf', docType: 'supporting_doc', stored: {
          storageKey: '', storageBackend: 'local', sha256: '', byteSize: bytes.length
        }, extracted: null, error: null, sourceDocumentId: null, state: 'live', createdAt: now, expiresAt: new Date(now.getTime() + 7 * 86400000)
      };
      await assert.rejects(storeUploadObject(drafts, failed, transactions, interrupted, {
        organizationId: admin.organizationId, bundleId: randomUUID(), filename: interrupted.filename, mimeType: interrupted.mimeType, content: bytes
      }));
      const saved = (await drafts.object(interrupted.id))!;
      assert.equal(saved.state, 'writing');
      assert.deepEqual(await storage.getObject(saved.stored.storageKey, saved.stored.storageBackend), bytes);
    });
    await t.test('expiry cleanup is repeatable and preserves bundle/evidence references', async () => {
      const usedSource = (await drafts.object(acceptedObject))!;
      await transactions.run(async (ctx) => {
        for (let i = 0; i < 55; i++)
          await drafts.saveObject({ ...usedSource, id: randomUUID(), draftId: null }, ctx);
      });
      now = new Date(now.getTime() + 8 * 86400000);
      assert.equal((await service.detail(vendor, partialId)).expired, true);
      await assert.rejects(service.preview(vendor, partialId, (await drafts.draft(partialId))!.revision));
      await service.cleanup();
      await service.cleanup();
      const used = (await drafts.object(acceptedObject))!, unused = (await drafts.object(orphanObject))!;
      assert.equal(used.state, 'live');
      assert.equal(unused.state, 'deleted');
      assert.ok((await storage.getObject(used.stored.storageKey, used.stored.storageBackend)).length);
      await assert.rejects(storage.getObject(unused.stored.storageKey, unused.stored.storageBackend));
      assert.ok((await service.objectContent(admin, attachmentId)).content.length);
      assert.equal((await drafts.object(interrupted.id))!.state, 'deleted');
      await assert.rejects(storage.getObject(interrupted.stored.storageKey, interrupted.stored.storageBackend));
    });
  }
  finally {
    await pool?.end();
    await setup.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await setup.end();
    await rm(root, { recursive: true, force: true });
  }
});
