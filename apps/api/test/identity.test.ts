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
import { createIdentityStore } from './helpers/module-fixtures';
import { IDENTITY_REPOSITORY } from '../src/modules/identity/application/identity.ports';
import { hashPassword, verifyPassword } from '../src/modules/identity/infrastructure/password';
import { sessionHash } from '../src/modules/identity/infrastructure/identity-crypto';

import type { AccountRole } from '../src/modules/identity/domain/identity';

type Account = { id: string; email: string; passwordHash: string; role: AccountRole; createdAt: Date };
type Session = { tokenHash: string; accountId: string | null; csrfToken: string; expiresAt: Date };
// Test-only persistence adapter. Production always uses PostgreSQL via IdentityStore.
class MemoryStore {
  accounts: Account[] = [];
  sessions = new Map<string, Session>();
  async findAccount(email: string) { return this.accounts.find(value => value.email === email); }
  async createAccount(email: string, passwordHash: string, role: AccountRole = 'student') {
    if (await this.findAccount(email)) return undefined;
    const value: Account = { id: randomUUID(), email, passwordHash, role, createdAt: new Date() };
    this.accounts.push(value); return value;
  }
  async findSession(hash: string) {
    const session = this.sessions.get(hash);
    if (!session || session.expiresAt <= new Date()) return undefined;
    const owner = this.accounts.find(value => value.id === session.accountId);
    return { session, account: owner ? { id: owner.id, email: owner.email, role: owner.role } : null };
  }
  async rotateSession(old: string | undefined, value: Session) { if (old) this.sessions.delete(old); this.sessions.set(value.tokenHash, value); }
  async revoke(hash: string) { this.sessions.delete(hash); }
  async deleteAccount(accountId: string) { this.accounts = this.accounts.filter(value => value.id !== accountId); }
}
const password = 'test-only-long-password';
const origin = 'http://127.0.0.1:5173';
async function setup(t: { after: (fn: () => Promise<void>) => void }) {
  const store = new MemoryStore();
  const config = readApiConfig({ API_WEB_ORIGIN: origin });
  const module = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(API_CONFIG).useValue(config)
    .overrideProvider(IDENTITY_REPOSITORY).useValue(store).compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: false, bodyParser: false });
  configureHttp(app, config); await app.init(); t.after(() => app.close());
  const server = app.getHttpServer();
  const agent = request.agent(server);
  const anon = await agent.get('/api/v1/auth/session').expect(200);
  const register = (email: string) => agent.post('/api/v1/auth/register').set('Origin', origin).set('X-XSRF-TOKEN', anon.body.csrfToken).send({ email, password });
  return { store, server, agent, anon, register };
}
test('registration normalizes email, rotates session and returns a safe account DTO', async t => {
  const { agent, anon, register, store } = await setup(t);
  const result = await register('  Wanderer@Example.test ').expect(201);
  assert.equal(result.body.account.email, 'wanderer@example.test');
  assert.equal(result.body.account.role, 'student');
  assert.notEqual(result.body.csrfToken, anon.body.csrfToken);
  assert.ok(!JSON.stringify(result.body).includes('password'));
  const cookie = result.headers['set-cookie'][0];
  assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Lax/);
  assert.notEqual(cookie, anon.headers['set-cookie'][0]);
  assert.equal(store.sessions.size, 1);
  assert.ok(!store.sessions.has(cookie.split(';')[0].split('=')[1]));
  const current = await agent.get('/api/v1/auth/session').expect(200);
  assert.equal(current.body.account.id, result.body.account.id);
  await agent.post('/api/v1/auth/logout').set('Origin', origin).set('X-XSRF-TOKEN', anon.body.csrfToken).expect(403);
  await agent.post('/api/v1/auth/register').set('Origin', origin).set('X-XSRF-TOKEN', result.body.csrfToken)
    .send({ email: 'other@example.test', password, role: 'operator' }).expect(400);
  await agent.post('/api/v1/auth/register').set('Origin', origin).set('X-XSRF-TOKEN', result.body.csrfToken)
    .send({ email: 'WANDERER@example.test', password }).expect(409);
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
  const cookies: unknown = result.headers['set-cookie'];
  assert.ok(Array.isArray(cookies));
  assert.ok(cookies.some((value: string) => value.startsWith(modern + ';') && value.includes(expiry.toUTCString()) && value.includes('HttpOnly')));
  assert.ok(cookies.some((value: string) => value.startsWith('BTP_SESSION=;')));
  assert.equal(store.sessions.get(sessionHash(token))!.expiresAt, expiry);
  const second = 'b'.repeat(64);
  store.sessions.set(sessionHash(second), { ...store.sessions.get(sessionHash(token))!, tokenHash: sessionHash(second) });
  const logout = await request(server).post('/api/v1/auth/logout').set('Cookie', `${modern}; BTP_SESSION=${second}`)
    .set('Origin', origin).set('X-XSRF-TOKEN', signed.body.csrfToken).expect(204);
  assert.equal(store.sessions.size, 0);
  assert.equal(logout.headers['set-cookie'].length, 2);
  await request(server).get('/api/v1/me/profile').set('Cookie', legacy).expect(401);
});

test('new cookie takes precedence and legacy support does not bypass authentication or CSRF', async t => {
  const { server, register } = await setup(t);
  const signed = await register('precedence@example.test').expect(201);
  const legacy = signed.headers['set-cookie'][0].split(';')[0].replace('PYNEATH_SESSION=', 'BTP_SESSION=');
  for (const cookie of [`PYNEATH_SESSION=invalid; ${legacy}`, `PYNEATH_SESSION=${'c'.repeat(64)}; ${legacy}`, 'BTP_SESSION=invalid']) {
    await request(server).get('/api/v1/me/profile').set('Cookie', cookie).expect(401);
  }
  await request(server).post('/api/v1/auth/logout').set('Cookie', legacy).set('Origin', origin).expect(403);
  await request(server).post('/api/v1/auth/logout').set('Cookie', legacy).set('Origin', 'https://evil.test')
    .set('X-XSRF-TOKEN', signed.body.csrfToken).expect(403);
});
test('CSRF rejects absent, forged, stale tokens and foreign origins without registering', async t => {
  const { agent, anon, store } = await setup(t);
  for (const headers of [{}, { Origin: origin, 'X-XSRF-TOKEN': '0'.repeat(64) }, { Origin: 'https://evil.test', 'X-XSRF-TOKEN': anon.body.csrfToken }]) {
    await agent.post('/api/v1/auth/register').set(headers).send({ email: 'nobody@example.test', password }).expect(403);
  }
  assert.equal(store.accounts.length, 0);
});
test('login errors do not disclose account existence; logout and expiry revoke access', async t => {
  const { agent, store, server, register } = await setup(t);
  const signed = await register('owner@example.test').expect(201);
  const cookie = signed.headers['set-cookie'][0].split(';')[0];
  const csrf = signed.body.csrfToken;
  const wrong = await agent.post('/api/v1/auth/login').set('Origin', origin).set('X-XSRF-TOKEN', csrf).send({ email: 'owner@example.test', password: 'a-wrong-long-password' }).expect(401);
  const missing = await agent.post('/api/v1/auth/login').set('Origin', origin).set('X-XSRF-TOKEN', csrf).send({ email: 'missing@example.test', password }).expect(401);
  assert.equal(wrong.body.message, missing.body.message);
  const logged = await agent.post('/api/v1/auth/login').set('Origin', origin).set('X-XSRF-TOKEN', csrf).send({ email: 'owner@example.test', password }).expect(200);
  await request(server).get('/api/v1/me/profile').set('Cookie', cookie).expect(401);
  await agent.post('/api/v1/auth/logout').set('Origin', origin).set('X-XSRF-TOKEN', logged.body.csrfToken).expect(204);
  await request(server).get('/api/v1/me/profile').set('Cookie', logged.headers['set-cookie'][0].split(';')[0]).expect(401);
  const anon = await agent.get('/api/v1/auth/session').expect(200);
  const relogged = await agent.post('/api/v1/auth/login').set('Origin', origin).set('X-XSRF-TOKEN', anon.body.csrfToken).send({ email: 'owner@example.test', password }).expect(200);
  const token = relogged.headers['set-cookie'][0].split(';')[0].split('=')[1];
  store.sessions.get(sessionHash(token))!.expiresAt = new Date(0);
  await agent.get('/api/v1/me/profile').expect(401);
});
test('identity separation is server enforced and the removed admin route stays absent', async t => {
  const { agent, server, register } = await setup(t);
  await request(server).get('/api/v1/me/profile').set('X-User-ID', 'admin').set('Authorization', 'Bearer admin').expect(401);
  await register('owner@example.test').expect(201);
  await agent.get('/api/v1/admin/accounts').expect(404);
  const other = request.agent(server);
  const anon = await other.get('/api/v1/auth/session').expect(200);
  const second = await other.post('/api/v1/auth/register').set('Origin', origin).set('X-XSRF-TOKEN', anon.body.csrfToken).send({ email: 'second@example.test', password }).expect(201);
  const first = await agent.get('/api/v1/auth/session').expect(200);
  assert.notEqual(first.body.account.id, second.body.account.id);
  assert.equal(first.body.account.email, 'owner@example.test');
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
test('guest login issues HttpOnly session cookie + CSRF token with synthetic email', async t => {
  const { agent, anon, store } = await setup(t);
  await agent.post('/api/v1/auth/guest').set('Origin', origin).set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ displayName: 'A' }).expect(400);
  const res = await agent.post('/api/v1/auth/guest').set('Origin', origin).set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ displayName: 'Cáo Rừng' }).expect(200);
  assert.equal(res.body.authenticated, true);
  assert.equal(res.body.account.role, 'student');
  assert.match(res.body.account.email, /^guest-[a-z0-9]+-[a-f0-9]+@guest\.pyneath\.local$/);
  const cookie = res.headers['set-cookie'][0];
  assert.match(cookie, /HttpOnly/);
  assert.equal(store.sessions.size, 1);
  const current = await agent.get('/api/v1/auth/session').expect(200);
  assert.equal(current.body.account.id, res.body.account.id);
});
test('demo-login provisions student and instructor accounts with CSRF and HttpOnly cookies', async t => {
  const { server, store } = await setup(t);
  const studentAgent = request.agent(server);
  const anon = await studentAgent.get('/api/v1/auth/session').expect(200);
  await studentAgent.post('/api/v1/auth/demo-login').set('Origin', origin).set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ role: 'admin' }).expect(400);
  const studentRes = await studentAgent.post('/api/v1/auth/demo-login').set('Origin', origin).set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ role: 'student' }).expect(200);
  assert.equal(studentRes.body.authenticated, true);
  assert.equal(studentRes.body.account.email, 'student@pyneath.edu');
  assert.equal(studentRes.body.account.role, 'student');
  assert.match(studentRes.headers['set-cookie'][0], /HttpOnly/);

  const instructorAgent = request.agent(server);
  const anon2 = await instructorAgent.get('/api/v1/auth/session').expect(200);
  const instrRes = await instructorAgent.post('/api/v1/auth/demo-login').set('Origin', origin).set('X-XSRF-TOKEN', anon2.body.csrfToken)
    .send({ role: 'instructor' }).expect(200);
  assert.equal(instrRes.body.account.email, 'instructor@pyneath.edu');
  assert.equal(instrRes.body.account.role, 'instructor');
  assert.equal(store.accounts.length, 2);
});
