import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { onboardingViewSchema } from '@pyneath/contracts';
import { AppModule } from '../src/app.module';
import { API_CONFIG, readApiConfig } from '../src/platform/config/api-config';
import { configureHttp } from '../src/platform/http/configure-http';
import { DatabaseService } from '../src/platform/database/database.service';
import { SmartUploadWorker } from '../src/modules/reconciliation/infrastructure/smart-upload.worker';
import { ShowcaseService } from '../src/modules/reconciliation/application/showcase.service';

test('HTTP/PostgreSQL onboarding, registration and additive migration', { skip: !process.env.PYNEATH_TEST_DATABASE_URL }, async t => {
  const schema = 'onboarding_test_' + randomUUID().replaceAll('-', '');
  const setup = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 1 });
  let pool: Pool | undefined, app: NestExpressApplication | undefined;
  try {
    await setup.query(`CREATE SCHEMA "${schema}"`);
    await setup.query(`SET search_path TO "${schema}"`);
    const migrations = resolve(__dirname, '../../drizzle');
    const files = readdirSync(migrations).filter(name => /^\d+.*\.sql$/.test(name)).sort();
    for (const name of files.filter(name => !name.startsWith('0005_'))) await setup.query(readFileSync(resolve(migrations, name), 'utf8').replaceAll('"public"', `"${schema}"`));
    const preserved = randomUUID();
    await setup.query('INSERT INTO organizations(id,name,tax_code) VALUES($1,$2,$3)', [preserved, 'P06 organization to preserve', '0100109106']);
    const before = (await setup.query('SELECT row_to_json(o) value FROM organizations o WHERE id=$1', [preserved])).rows[0].value;
    await t.test('migration keeps existing data and adds only onboarding state', async () => {
      await setup.query(readFileSync(resolve(migrations, '0005_onboarding.sql'), 'utf8').replaceAll('"public"', `"${schema}"`));
      assert.deepEqual((await setup.query('SELECT row_to_json(o) value FROM organizations o WHERE id=$1', [preserved])).rows[0].value, before);
      assert.equal((await setup.query('SELECT count(*)::int count FROM onboarding_state')).rows[0].count, 0);
      assert.equal((await setup.query('SELECT count(*)::int count FROM information_schema.tables WHERE table_schema=$1', [schema])).rows[0].count, 25);
    });
    pool = new Pool({ connectionString: process.env.PYNEATH_TEST_DATABASE_URL, max: 3, options: `-c search_path=${schema} -c statement_timeout=10000` });
    const config = readApiConfig({ API_WEB_ORIGIN: 'http://127.0.0.1:4173', API_AGENT_SERVICE_URL: 'http://127.0.0.1:59999', API_AGENT_TIMEOUT_MS: '500' });
    const module = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(API_CONFIG).useValue(config)
      .overrideProvider(DatabaseService).useValue({ db: drizzle(pool) }).overrideProvider(SmartUploadWorker).useValue({}).compile();
    app = module.createNestApplication<NestExpressApplication>({ logger: false, bodyParser: false }); configureHttp(app, config); await app.init();
    const server = app.getHttpServer(), endpoint = '/api/v1/admin/onboarding', password = 'Onboarding-test-pass-16c';
    async function register(suffix: string) {
      const client = request.agent(server), session = await client.get('/api/v1/auth/session').expect(200);
      const data = { organizationName: 'Verune HTTP ' + suffix, taxCode: '0100109106', fullName: 'Admin HTTP', email: suffix + '@onboarding.test', password };
      const response = await client.post('/api/v1/auth/register').set('Origin', config.API_WEB_ORIGIN).set('X-XSRF-TOKEN', session.body.csrfToken).send(data).expect(201);
      return { client, data, account: response.body.account, auth: 'Bearer ' + response.body.bearerToken };
    }
    async function login(email: string) {
      const client = request.agent(server), session = await client.get('/api/v1/auth/session').expect(200);
      return (await client.post('/api/v1/auth/login').set('Origin', config.API_WEB_ORIGIN).set('X-XSRF-TOKEN', session.body.csrfToken).send({ email, password }).expect(200)).body;
    }
    const one = await register('one-' + randomUUID()), two = await register('two-' + randomUUID());
    const get = async (auth = one.auth) => onboardingViewSchema.parse((await request(server).get(endpoint).set('Authorization', auth).expect(200)).body.onboarding);
    await t.test('progress comes from server facts, policy review is explicit and scoped', async () => {
      await request(server).get(endpoint).expect(401);
      const initial = await get();
      assert.deepEqual(initial.items, { organization: true, accountant: false, vendor: false, policy: false, bundle: false });
      await request(server).patch(endpoint).set('Authorization', one.auth).send({ collapsed: true, organizationId: two.account.organizationId }).expect(400);
      await request(server).patch(endpoint).set('Authorization', one.auth).send({ collapsed: true }).expect(200);
      assert.equal((await get()).collapsed, true); assert.equal((await get(two.auth)).collapsed, false);
      const created = await request(server).post('/api/v1/admin/users').set('Authorization', one.auth)
        .send({ fullName: 'Accountant HTTP', email: randomUUID() + '@onboarding.test', password, role: 'accountant' }).expect(201);
      assert.equal((await get()).items.accountant, true);
      await request(server).patch('/api/v1/admin/users/' + created.body.user.id).set('Authorization', one.auth).send({ status: 'disabled' }).expect(200);
      assert.equal((await get()).items.accountant, false);
      const vendor = await request(server).post('/api/v1/reconciliation/vendors').set('Authorization', one.auth)
        .send({ code: 'V-ONBOARD', name: 'Vendor HTTP', taxCode: '0100109106', email: 'vendor@onboarding.test' }).expect(201);
      assert.equal((await get()).items.vendor, true);
      await pool!.query("INSERT INTO upload_drafts(id,organization_id,owner_id,mode,revision,groups,expires_at,updated_at) VALUES($1,$2,$3,'automatic',1,'[]',now()+interval '7 days',now())", [randomUUID(), one.account.organizationId, one.account.id]);
      assert.equal((await get()).items.bundle, false);
      await pool!.query("INSERT INTO reconciliation_bundles(id,organization_id,vendor_id,bundle_code,status,submitted_by) VALUES($1,$2,$3,$4,'needs_review',$5)", [randomUUID(), one.account.organizationId, vendor.body.vendor.id, 'P07-HTTP', one.account.id]);
      assert.equal((await get()).items.bundle, true);
      await request(server).post(endpoint + '/policy-review').set('Authorization', one.auth).send({ policyRevision: initial.policyRevision }).expect(201);
      assert.equal((await get()).items.policy, true); assert.equal((await get(two.auth)).items.policy, false);
      await pool!.query('UPDATE tolerance_policies SET ocr_required_threshold=96, updated_at=now() WHERE organization_id=$1', [one.account.organizationId]);
      const changed = await get(); assert.notEqual(changed.policyRevision, initial.policyRevision); assert.equal(changed.items.policy, false);
      await request(server).post(endpoint + '/policy-review').set('Authorization', one.auth).send({ policyRevision: initial.policyRevision }).expect(409);
      await request(server).post(endpoint + '/policy-review').set('Authorization', one.auth).send({ policyRevision: changed.policyRevision }).expect(201);
      assert.equal((await get()).items.policy, true);
      const reauthenticated = await login(one.data.email); assert.equal((await get('Bearer ' + reauthenticated.bearerToken)).collapsed, true);
      const secondAdmin = await request(server).post('/api/v1/admin/users').set('Authorization', one.auth).send({ fullName: 'Second Admin', email: randomUUID() + '@onboarding.test', password, role: 'admin' }).expect(201);
      const second = await login(secondAdmin.body.user.email), secondView = await get('Bearer ' + second.bearerToken);
      assert.equal(secondView.items.policy, true); assert.equal(secondView.collapsed, false);
      await pool!.query('UPDATE users SET status=$1 WHERE id=$2', ['active', created.body.user.id]);
      const staff = await login(created.body.user.email);
      await request(server).get(endpoint).set('Authorization', 'Bearer ' + staff.bearerToken).expect(403);
      await request(server).patch(endpoint).set('Authorization', 'Bearer ' + staff.bearerToken).send({ collapsed: false }).expect(403);
    });
    await t.test('concurrent registration creates one organization; committed session survives lost response', async () => {
      const client = request.agent(server), session = await client.get('/api/v1/auth/session').expect(200);
      const data = { organizationName: 'Concurrent HTTP Org', taxCode: '0100109106', fullName: 'Concurrent Admin', email: randomUUID() + '@onboarding.test', password };
      const responses = await Promise.all([1,2].map(() => client.post('/api/v1/auth/register').set('Origin', config.API_WEB_ORIGIN).set('X-XSRF-TOKEN', session.body.csrfToken).send(data)));
      assert.deepEqual(responses.map(r => r.status).sort(), [201,409]);
      assert.equal((await pool!.query('SELECT count(*)::int count FROM organizations WHERE name=$1', [data.organizationName])).rows[0].count, 1);
      const committed = responses.find(r => r.status === 201)!;
      const restored = await request(server).get('/api/v1/auth/session').set('Cookie', committed.headers['set-cookie']).expect(200);
      assert.equal(restored.body.account.email, data.email);
    });
    await t.test('evaluation metadata survives session reload and cannot mark real setup progress', async () => {
      const evaluation = await module.get(ShowcaseService).createEvaluationOrg();
      const admin = evaluation.accounts.find(a => a.role === 'admin')!;
      const client = request.agent(server), session = await client.get('/api/v1/auth/session').expect(200);
      const auth = await client.post('/api/v1/auth/login').set('Origin', config.API_WEB_ORIGIN).set('X-XSRF-TOKEN', session.body.csrfToken).send({ email: admin.email, password: admin.password }).expect(200);
      assert.equal(auth.body.account.isEvaluation, true);
      assert.equal((await client.get('/api/v1/auth/session').expect(200)).body.account.isEvaluation, true);
      const view = await get('Bearer ' + auth.body.bearerToken); assert.equal(view.isEvaluation, true); assert.ok(Object.values(view.items).every(value => !value));
      await request(server).post(endpoint + '/policy-review').set('Authorization', 'Bearer ' + auth.body.bearerToken).send({ policyRevision: view.policyRevision }).expect(403);
    });
  } finally { await app?.close(); await pool?.end(); await setup.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); await setup.end(); }
});
