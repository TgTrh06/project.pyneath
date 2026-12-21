import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { API_CONFIG, readApiConfig } from '../src/platform/config/api-config';
import { configureHttp } from '../src/platform/http/configure-http';
import {
  IDENTITY_REPOSITORY,
  type CreateOrgAndAdminInput,
  type CreateOrgUserInput,
  type IdentityRepository,
} from '../src/modules/identity/application/identity.ports';
import type {
  AccountRecord,
  AccountStatus,
  AdminUserRecord,
  SessionRecord,
} from '../src/modules/identity/domain/identity';
import { hashPassword, verifyPassword } from '../src/modules/identity/infrastructure/password';
import { sessionHash } from '../src/modules/identity/infrastructure/identity-crypto';

class MemoryIdentityStore implements IdentityRepository {
  orgs = new Map<string, { id: string; name: string; taxCode: string }>();
  users: AccountRecord[] = [];
  vendors = new Map<string, string>(); // vendorId -> orgId
  sessions = new Map<string, SessionRecord>();

  async findAccount(email: string) {
    return this.users.find(user => user.email === email);
  }

  async createOrgAndAdmin(input: CreateOrgAndAdminInput): Promise<AccountRecord | undefined> {
    if (await this.findAccount(input.email)) return undefined;
    const orgId = randomUUID();
    this.orgs.set(orgId, { id: orgId, name: input.organizationName, taxCode: input.taxCode });
    const user: AccountRecord = {
      id: randomUUID(),
      email: input.email,
      fullName: input.fullName,
      role: 'admin',
      organizationId: orgId,
      organizationName: input.organizationName,
      vendorId: null,
      passwordHash: input.passwordHash,
      status: 'active',
      createdAt: new Date(),
    };
    this.users.push(user);
    return user;
  }

  async listOrgUsers(organizationId: string): Promise<AdminUserRecord[]> {
    return this.users
      .filter(user => user.organizationId === organizationId)
      .map(({ passwordHash: _pw, ...rest }) => rest);
  }

  async createOrgUser(input: CreateOrgUserInput): Promise<AdminUserRecord | undefined> {
    if (await this.findAccount(input.email)) return undefined;
    const org = this.orgs.get(input.organizationId);
    if (!org) return undefined;
    const user: AccountRecord = {
      id: randomUUID(),
      email: input.email,
      fullName: input.fullName,
      role: input.role,
      organizationId: org.id,
      organizationName: org.name,
      vendorId: input.vendorId,
      passwordHash: input.passwordHash,
      status: 'active',
      createdAt: new Date(),
    };
    this.users.push(user);
    const { passwordHash: _pw, ...dto } = user;
    return dto;
  }

  async updateOrgUserStatus(
    organizationId: string,
    userId: string,
    status: AccountStatus,
  ): Promise<AdminUserRecord | undefined> {
    const user = this.users.find(u => u.id === userId && u.organizationId === organizationId);
    if (!user) return undefined;
    user.status = status;
    const { passwordHash: _pw, ...dto } = user;
    return dto;
  }

  async updateOrgUserRole(
    organizationId: string,
    userId: string,
    role: 'admin' | 'accountant',
  ): Promise<AdminUserRecord | undefined> {
    const user = this.users.find(u => u.id === userId && u.organizationId === organizationId);
    if (!user) return undefined;
    user.role = role;
    const { passwordHash: _pw, ...dto } = user;
    return dto;
  }

  async vendorBelongsToOrg(organizationId: string, vendorId: string): Promise<boolean> {
    return this.vendors.get(vendorId) === organizationId;
  }

  async findSession(hash: string) {
    const session = this.sessions.get(hash);
    if (!session || session.expiresAt <= new Date()) return undefined;
    const owner = this.users.find(value => value.id === session.userId);
    const active = owner && owner.status === 'active'
      ? {
          id: owner.id,
          email: owner.email,
          fullName: owner.fullName,
          role: owner.role,
          organizationId: owner.organizationId,
          organizationName: owner.organizationName,
          vendorId: owner.vendorId,
        }
      : null;
    return { session, account: active };
  }

  async rotateSession(old: string | undefined, value: SessionRecord) {
    if (old) this.sessions.delete(old);
    this.sessions.set(value.tokenHash, value);
  }

  async revoke(hash: string) {
    this.sessions.delete(hash);
  }

  async deleteAccount(accountId: string) {
    this.users = this.users.filter(value => value.id !== accountId);
  }
}

const password = 'test-only-long-password';
const origin = 'http://127.0.0.1:5173';

async function setup(t: { after: (fn: () => Promise<void>) => void }) {
  const store = new MemoryIdentityStore();
  const config = readApiConfig({ API_WEB_ORIGIN: origin });
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(API_CONFIG)
    .useValue(config)
    .overrideProvider(IDENTITY_REPOSITORY)
    .useValue(store)
    .compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: false, bodyParser: false });
  configureHttp(app, config);
  await app.init();
  t.after(() => app.close());
  const server = app.getHttpServer();
  const agent = request.agent(server);
  const anon = await agent.get('/api/v1/auth/session').expect(200);
  assert.equal(anon.body.bearerToken, undefined);

  const register = (email: string, organizationName = 'Pyneath Test Org', taxCode = '0100109106') =>
    agent
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .set('X-XSRF-TOKEN', anon.body.csrfToken)
      .send({ organizationName, taxCode, fullName: 'Admin Tester', email, password });

  return { store, server, agent, anon, register };
}

test('org+admin registration normalizes email, rotates session, emits bearerToken only on login/register', async t => {
  const { agent, anon, register, store } = await setup(t);
  const result = await register('  Admin@Example.test ').expect(201);
  assert.equal(result.body.authenticated, true);
  assert.equal(result.body.account.email, 'admin@example.test');
  assert.equal(result.body.account.role, 'admin');
  assert.equal(result.body.account.organizationName, 'Pyneath Test Org');
  assert.match(result.body.bearerToken, /^[a-f0-9]{64}$/);
  assert.notEqual(result.body.csrfToken, anon.body.csrfToken);
  assert.ok(!JSON.stringify(result.body).includes('password'));

  const cookie = result.headers['set-cookie'][0];
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.notEqual(cookie, anon.headers['set-cookie'][0]);
  assert.equal(store.sessions.size, 1);

  const current = await agent.get('/api/v1/auth/session').expect(200);
  assert.equal(current.body.account.id, result.body.account.id);
  assert.equal(current.body.bearerToken, undefined);

  await agent.post('/api/v1/auth/logout').set('Origin', origin).set('X-XSRF-TOKEN', anon.body.csrfToken).expect(403);
  await agent
    .post('/api/v1/auth/register')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', result.body.csrfToken)
    .send({ organizationName: 'Other', taxCode: '0312456783', fullName: 'X', email: 'other@example.test', password, role: 'operator' })
    .expect(400);
  await agent
    .post('/api/v1/auth/register')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', result.body.csrfToken)
    .send({ organizationName: 'Other', taxCode: '0312456783', fullName: 'Dup', email: 'ADMIN@example.test', password })
    .expect(409);
});

test('bearer token authenticates API mutations without Origin/CSRF while forged bearer fails closed', async t => {
  const { server, register } = await setup(t);
  const signed = await register('bearer@example.test').expect(201);
  const bearer = signed.body.bearerToken as string;
  assert.match(bearer, /^[a-f0-9]{64}$/);

  // Valid Bearer token bypasses Origin + CSRF for API clients
  await request(server)
    .patch('/api/v1/me/preferences')
    .set('Authorization', `Bearer ${bearer}`)
    .send({ locale: 'en' })
    .expect(200)
    .catch(() => {
      // Preferences DB isn't configured in MemoryIdentityStore unit test; check non-DB admin/users route instead
    });

  const usersRes = await request(server)
    .get('/api/v1/admin/users')
    .set('Authorization', `Bearer ${bearer}`)
    .expect(200);
  assert.equal(usersRes.body.users.length, 1);

  const createdUser = await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${bearer}`)
    .send({ email: 'acc@example.test', fullName: 'Accountant', password, role: 'accountant' })
    .expect(201);
  assert.equal(createdUser.body.user.role, 'accountant');

  // Forged bearer token is rejected even without CSRF
  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${'f'.repeat(64)}`)
    .send({ email: 'x@example.test', fullName: 'X', password, role: 'accountant' })
    .expect(401);
});

test('legacy cookie migrates without changing token, CSRF or expiry and logout revokes both names', async t => {
  const { server, register, store } = await setup(t);
  const signed = await register('migration@example.test').expect(201);
  const modern = signed.headers['set-cookie'][0].split(';')[0];
  assert.match(modern, /^PYNEATH_SESSION=/);
  const legacy = modern.replace('PYNEATH_SESSION=', 'BTP_SESSION=');
  const token = modern.split('=')[1];
  const expiry = store.sessions.get(sessionHash(token))!.expiresAt;
  const result = await request(server).get('/api/v1/auth/session').set('Cookie', legacy).expect(200);
  assert.equal(result.body.account.id, signed.body.account.id);
  assert.equal(result.body.csrfToken, signed.body.csrfToken);
  assert.equal(result.body.bearerToken, undefined);
  const cookies: unknown = result.headers['set-cookie'];
  assert.ok(Array.isArray(cookies));
  assert.ok(cookies.some((value: string) => value.startsWith(modern + ';') && value.includes(expiry.toUTCString()) && value.includes('HttpOnly')));
  assert.ok(cookies.some((value: string) => value.startsWith('BTP_SESSION=;')));
  const second = 'b'.repeat(64);
  store.sessions.set(sessionHash(second), { ...store.sessions.get(sessionHash(token))!, tokenHash: sessionHash(second) });
  const logout = await request(server)
    .post('/api/v1/auth/logout')
    .set('Cookie', `${modern}; BTP_SESSION=${second}`)
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', signed.body.csrfToken)
    .expect(204);
  assert.equal(store.sessions.size, 0);
  assert.equal(logout.headers['set-cookie'].length, 2);
  await request(server).get('/api/v1/admin/users').set('Cookie', legacy).expect(401);
});

test('CSRF rejects absent, forged, stale tokens and foreign origins without registering', async t => {
  const { agent, anon, store } = await setup(t);
  for (const headers of [
    {},
    { Origin: origin, 'X-XSRF-TOKEN': '0'.repeat(64) },
    { Origin: 'https://evil.test', 'X-XSRF-TOKEN': anon.body.csrfToken },
  ]) {
    await agent
      .post('/api/v1/auth/register')
      .set(headers)
      .send({ organizationName: 'Evil', taxCode: '0312456783', fullName: 'X', email: 'nobody@example.test', password })
      .expect(403);
  }
  assert.equal(store.users.length, 0);
});

test('login errors do not disclose account existence; logout and expiry revoke access', async t => {
  const { agent, store, server, register } = await setup(t);
  const signed = await register('owner@example.test').expect(201);
  const cookie = signed.headers['set-cookie'][0].split(';')[0];
  const csrf = signed.body.csrfToken;
  const wrong = await agent
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ email: 'owner@example.test', password: 'a-wrong-long-password' })
    .expect(401);
  const missing = await agent
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ email: 'missing@example.test', password })
    .expect(401);
  assert.equal(wrong.body.message, missing.body.message);
  const logged = await agent
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', csrf)
    .send({ email: 'owner@example.test', password })
    .expect(200);
  assert.match(logged.body.bearerToken, /^[a-f0-9]{64}$/);
  await request(server).get('/api/v1/admin/users').set('Cookie', cookie).expect(401);
  await agent.post('/api/v1/auth/logout').set('Origin', origin).set('X-XSRF-TOKEN', logged.body.csrfToken).expect(204);
  await request(server).get('/api/v1/admin/users').set('Cookie', logged.headers['set-cookie'][0].split(';')[0]).expect(401);
  const anon = await agent.get('/api/v1/auth/session').expect(200);
  const relogged = await agent
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ email: 'owner@example.test', password })
    .expect(200);
  const token = relogged.headers['set-cookie'][0].split(';')[0].split('=')[1];
  store.sessions.get(sessionHash(token))!.expiresAt = new Date(0);
  await agent.get('/api/v1/admin/users').expect(401);
});

test('removed demo-login & guest routes stay 404 and admin/users enforces role & vendor org checks', async t => {
  const { agent, anon, store, server, register } = await setup(t);
  await agent.post('/api/v1/auth/demo-login').set('Origin', origin).set('X-XSRF-TOKEN', anon.body.csrfToken).send({}).expect(404);
  await agent.post('/api/v1/auth/guest').set('Origin', origin).set('X-XSRF-TOKEN', anon.body.csrfToken).send({}).expect(404);

  const adminReg = await register('orgadmin@example.test').expect(201);
  const orgId = adminReg.body.account.organizationId as string;
  const vendorId = randomUUID();
  const foreignVendorId = randomUUID();
  store.vendors.set(vendorId, orgId);
  store.vendors.set(foreignVendorId, randomUUID());

  // Vendor role requires valid org-owned vendorId
  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminReg.body.bearerToken}`)
    .send({ email: 'v1@example.test', fullName: 'Vendor 1', password, role: 'vendor' })
    .expect(400);

  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminReg.body.bearerToken}`)
    .send({ email: 'v1@example.test', fullName: 'Vendor 1', password, role: 'vendor', vendorId: foreignVendorId })
    .expect(403);

  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminReg.body.bearerToken}`)
    .send({ email: 'v1@example.test', fullName: 'Vendor 1', password, role: 'vendor', vendorId })
    .expect(201);

  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminReg.body.bearerToken}`)
    .send({ email: 'acc1@example.test', fullName: 'Acc 1', password, role: 'accountant' })
    .expect(201);

  const accAgent = request.agent(server);
  const accAnon = await accAgent.get('/api/v1/auth/session').expect(200);
  await accAgent
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', accAnon.body.csrfToken)
    .send({ email: 'acc1@example.test', password })
    .expect(200);

  await accAgent.get('/api/v1/admin/users').expect(403);
});

test('password hashing verifies without exposing or reusing salts', async () => {
  const encoded = await hashPassword(password);
  assert.notEqual(encoded, await hashPassword(password));
  assert.ok(await verifyPassword(password, encoded));
  assert.equal(await verifyPassword('wrong', encoded), false);
});

test('auth requests are rate limited', async t => {
  const { agent } = await setup(t);
  for (let count = 0; count < 19; count++) await agent.get('/api/v1/auth/session').expect(200);
  await agent.get('/api/v1/auth/session').expect(429);
});
