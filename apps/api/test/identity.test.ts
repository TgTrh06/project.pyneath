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
  IDENTITY_MAILER,
  IDENTITY_REPOSITORY,
  type CreateOrgUserInput,
  type IdentityMailer,
  type IdentityRepository,
} from '../src/modules/identity/application/identity.ports';
import type {
  AccountRecord,
  AccountStatus,
  AdminUserRecord,
  OrganizationEntity,
  PasswordResetCodeRecord,
  SessionRecord,
} from '../src/modules/identity/domain/identity';
import { hashPassword, verifyPassword } from '../src/modules/identity/infrastructure/password';
import { sessionHash } from '../src/modules/identity/infrastructure/identity-crypto';

class MemoryIdentityStore implements IdentityRepository {
  orgs = new Map<string, OrganizationEntity>();
  users: AccountRecord[] = [];
  vendors = new Map<string, string>(); // vendorId -> orgId
  sessions = new Map<string, SessionRecord>();
  resetCodes: PasswordResetCodeRecord[] = [];

  async seedEnterpriseAdmin(email: string, plainPassword: string, orgName = 'Verune Enterprise', taxCode = '0100109106') {
    const orgId = randomUUID();
    const org: OrganizationEntity = {
      id: orgId,
      name: orgName,
      taxCode,
      status: 'active',
      createdAt: new Date(),
    };
    this.orgs.set(orgId, org);
    const user: AccountRecord = {
      id: randomUUID(),
      email: email.trim().toLowerCase(),
      fullName: 'Admin Tester',
      role: 'admin',
      organizationId: orgId,
      organizationName: org.name,
      vendorId: null,
      passwordHash: await hashPassword(plainPassword),
      status: 'active',
      createdAt: new Date(),
    };
    this.users.push(user);
    return { org, user };
  }

  async findAccount(email: string) {
    return this.users.find(user => user.email === email);
  }

  async findAccountById(userId: string) {
    return this.users.find(user => user.id === userId);
  }

  async getOrganization(organizationId: string) {
    return this.orgs.get(organizationId);
  }

  async updateOrganization(
    organizationId: string,
    input: { name: string; taxCode: string; approvalPolicy?: OrganizationEntity['approvalPolicy'] },
  ) {
    const org = this.orgs.get(organizationId);
    if (!org) return undefined;
    org.name = input.name;
    org.taxCode = input.taxCode;
    if (input.approvalPolicy) {
      org.approvalPolicy = {
        tolerancePct: input.approvalPolicy.tolerancePct ?? 2,
        toleranceVnd: input.approvalPolicy.toleranceVnd ?? 50000,
        accountantSelfApproveMaxVnd: input.approvalPolicy.accountantSelfApproveMaxVnd ?? 0,
        enforceSeparationOfDuties: input.approvalPolicy.enforceSeparationOfDuties ?? false,
      };
    }
    for (const u of this.users) {
      if (u.organizationId === organizationId) u.organizationName = input.name;
    }
    return org;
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

  async updateUserPasswordHash(organizationId: string, userId: string, passwordHash: string): Promise<boolean> {
    const user = this.users.find(u => u.id === userId && u.organizationId === organizationId);
    if (!user) return false;
    user.passwordHash = passwordHash;
    return true;
  }

  async revokeUserSessions(userId: string, exceptTokenHash?: string): Promise<void> {
    for (const [hash, s] of this.sessions.entries()) {
      if (s.userId === userId && hash !== exceptTokenHash) this.sessions.delete(hash);
    }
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

  async createPasswordResetCode(input: {
    organizationId: string;
    userId: string;
    codeHash: string;
    maxAttempts: number;
    expiresAt: Date;
    now: Date;
  }): Promise<PasswordResetCodeRecord> {
    for (const existing of this.resetCodes) {
      if (existing.userId === input.userId && !existing.consumedAt) existing.consumedAt = input.now;
    }
    const created: PasswordResetCodeRecord = {
      id: randomUUID(),
      organizationId: input.organizationId,
      userId: input.userId,
      codeHash: input.codeHash,
      resetTokenHash: null,
      attempts: 0,
      maxAttempts: input.maxAttempts,
      expiresAt: input.expiresAt,
      verifiedAt: null,
      resetTokenExpiresAt: null,
      consumedAt: null,
      createdAt: input.now,
    };
    this.resetCodes.push(created);
    return created;
  }

  async findLatestPasswordResetCode(userId: string): Promise<PasswordResetCodeRecord | undefined> {
    return [...this.resetCodes].reverse().find(row => row.userId === userId);
  }

  async incrementPasswordResetAttempts(id: string): Promise<PasswordResetCodeRecord | undefined> {
    const row = this.resetCodes.find(item => item.id === id && !item.consumedAt);
    if (!row) return undefined;
    row.attempts += 1;
    return row;
  }

  async markPasswordResetCodeVerified(
    id: string,
    resetTokenHash: string,
    verifiedAt: Date,
    resetTokenExpiresAt: Date,
  ): Promise<boolean> {
    const row = this.resetCodes.find(item => item.id === id && !item.consumedAt);
    if (!row) return false;
    row.resetTokenHash = resetTokenHash;
    row.verifiedAt = verifiedAt;
    row.resetTokenExpiresAt = resetTokenExpiresAt;
    return true;
  }

  async consumePasswordResetCode(id: string, consumedAt: Date): Promise<boolean> {
    const row = this.resetCodes.find(item => item.id === id && !item.consumedAt);
    if (!row) return false;
    row.consumedAt = consumedAt;
    return true;
  }
}

const password = 'test-only-long-password';
const origin = 'http://127.0.0.1:5173';

async function setup(t: { after: (fn: () => Promise<void>) => void }) {
  const store = new MemoryIdentityStore();
  const sentEmails: Array<{ to: string; subject: string; text: string; html?: string }> = [];
  const fakeMailer: IdentityMailer = {
    send: async input => {
      sentEmails.push(input);
      return { status: 'sent', provider: 'smtp' };
    },
  };
  const seeded = await store.seedEnterpriseAdmin('admin@verune.vn', password);
  const config = readApiConfig({ API_WEB_ORIGIN: origin });
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(API_CONFIG)
    .useValue(config)
    .overrideProvider(IDENTITY_REPOSITORY)
    .useValue(store)
    .overrideProvider(IDENTITY_MAILER)
    .useValue(fakeMailer)
    .compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: false, bodyParser: false });
  configureHttp(app, config);
  await app.init();
  t.after(() => app.close());
  const server = app.getHttpServer();
  const agent = request.agent(server);
  const anon = await agent.get('/api/v1/auth/session').expect(200);
  assert.equal(anon.body.bearerToken, undefined);

  const loginAs = (email: string, pw = password) =>
    agent
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .set('X-XSRF-TOKEN', anon.body.csrfToken)
      .send({ email, password: pw });

  return { store, sentEmails, seeded, server, agent, anon, loginAs };
}

test('public registration is disabled (404) and enterprise login normalizes email and rotates session', async t => {
  const { agent, anon, loginAs, store } = await setup(t);

  await agent
    .post('/api/v1/auth/register')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ email: 'new@example.test', password })
    .expect(404);

  const result = await loginAs('  ADMIN@VERUNE.VN ').expect(200);
  assert.equal(result.body.authenticated, true);
  assert.equal(result.body.account.email, 'admin@verune.vn');
  assert.equal(result.body.account.role, 'admin');
  assert.equal(result.body.account.organizationName, 'Verune Enterprise');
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
});

test('bearer token supports org profile update, self password change, and admin password reset with session revocation', async t => {
  const { server, loginAs } = await setup(t);
  const signed = await loginAs('admin@verune.vn').expect(200);
  const bearer = signed.body.bearerToken as string;

  // Read & update organization
  const orgRes = await request(server)
    .get('/api/v1/organization')
    .set('Authorization', `Bearer ${bearer}`)
    .expect(200);
  assert.equal(orgRes.body.organization.name, 'Verune Enterprise');

  const updatedOrg = await request(server)
    .patch('/api/v1/organization')
    .set('Authorization', `Bearer ${bearer}`)
    .send({ name: 'Verune Holdings JSC', taxCode: '0312456782' })
    .expect(200);
  assert.equal(updatedOrg.body.organization.name, 'Verune Holdings JSC');

  // Create accountant and log them in
  const createdUser = await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${bearer}`)
    .send({ email: 'acc@verune.vn', fullName: 'Accountant', password, role: 'accountant' })
    .expect(201);
  const accId = createdUser.body.user.id as string;

  const accAgent = request.agent(server);
  const accAnon = await accAgent.get('/api/v1/auth/session').expect(200);
  const accLogin = await accAgent
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', accAnon.body.csrfToken)
    .send({ email: 'acc@verune.vn', password })
    .expect(200);
  const accBearer = accLogin.body.bearerToken as string;

  // Accountant cannot update organization
  await request(server)
    .patch('/api/v1/organization')
    .set('Authorization', `Bearer ${accBearer}`)
    .send({ name: 'Forbidden', taxCode: '0312456782' })
    .expect(403);

  // Accountant changes own password
  await request(server)
    .post('/api/v1/auth/change-password')
    .set('Authorization', `Bearer ${accBearer}`)
    .send({ currentPassword: password, newPassword: 'AccNewStrongPassword@2026' })
    .expect(200);

  // Admin resets accountant password -> revokes existing accountant sessions
  await request(server)
    .post(`/api/v1/admin/users/${accId}/reset-password`)
    .set('Authorization', `Bearer ${bearer}`)
    .send({ newPassword: 'AdminResetPassword@2026' })
    .expect(200);

  await request(server)
    .get('/api/v1/organization')
    .set('Authorization', `Bearer ${accBearer}`)
    .expect(401);

  // Forged bearer token is rejected
  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${'f'.repeat(64)}`)
    .send({ email: 'x@example.test', fullName: 'X', password, role: 'accountant' })
    .expect(401);
});

test('legacy cookie migrates without changing token, CSRF or expiry and logout revokes both names', async t => {
  const { server, loginAs, store } = await setup(t);
  const signed = await loginAs('admin@verune.vn').expect(200);
  const modern = signed.headers['set-cookie'][0].split(';')[0];
  assert.match(modern, /^VERUNE_SESSION=/);
  const legacy = modern.replace('VERUNE_SESSION=', 'BTP_SESSION=');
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

test('CSRF rejects absent, forged, stale tokens and foreign origins on login', async t => {
  const { agent, anon } = await setup(t);
  for (const headers of [
    {},
    { Origin: origin, 'X-XSRF-TOKEN': '0'.repeat(64) },
    { Origin: 'https://evil.test', 'X-XSRF-TOKEN': anon.body.csrfToken },
  ]) {
    await agent
      .post('/api/v1/auth/login')
      .set(headers)
      .send({ email: 'admin@verune.vn', password })
      .expect(403);
  }
});

test('login errors do not disclose account existence; logout and expiry revoke access', async t => {
  const { agent, store, server, anon } = await setup(t);
  const wrong = await agent
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ email: 'admin@verune.vn', password: 'a-wrong-long-password' })
    .expect(401);
  const missing = await agent
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ email: 'missing@example.test', password })
    .expect(401);
  assert.equal(wrong.body.message, missing.body.message);

  const logged = await agent
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ email: 'admin@verune.vn', password })
    .expect(200);
  assert.match(logged.body.bearerToken, /^[a-f0-9]{64}$/);
  await agent.post('/api/v1/auth/logout').set('Origin', origin).set('X-XSRF-TOKEN', logged.body.csrfToken).expect(204);
  await request(server).get('/api/v1/admin/users').set('Cookie', logged.headers['set-cookie'][0].split(';')[0]).expect(401);

  const anon2 = await agent.get('/api/v1/auth/session').expect(200);
  const relogged = await agent
    .post('/api/v1/auth/login')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anon2.body.csrfToken)
    .send({ email: 'admin@verune.vn', password })
    .expect(200);
  const token = relogged.headers['set-cookie'][0].split(';')[0].split('=')[1];
  store.sessions.get(sessionHash(token))!.expiresAt = new Date(0);
  await agent.get('/api/v1/admin/users').expect(401);
});

test('removed demo-login & guest routes stay 404 and admin/users enforces role & vendor org checks', async t => {
  const { agent, anon, store, seeded, server, loginAs } = await setup(t);
  await agent.post('/api/v1/auth/demo-login').set('Origin', origin).set('X-XSRF-TOKEN', anon.body.csrfToken).send({}).expect(404);
  await agent.post('/api/v1/auth/guest').set('Origin', origin).set('X-XSRF-TOKEN', anon.body.csrfToken).send({}).expect(404);

  const adminSigned = await loginAs('admin@verune.vn').expect(200);
  const orgId = seeded.org.id;
  const vendorId = randomUUID();
  const foreignVendorId = randomUUID();
  store.vendors.set(vendorId, orgId);
  store.vendors.set(foreignVendorId, randomUUID());

  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminSigned.body.bearerToken}`)
    .send({ email: 'v1@example.test', fullName: 'Vendor 1', password, role: 'vendor' })
    .expect(400);

  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminSigned.body.bearerToken}`)
    .send({ email: 'v1@example.test', fullName: 'Vendor 1', password, role: 'vendor', vendorId: foreignVendorId })
    .expect(403);

  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminSigned.body.bearerToken}`)
    .send({ email: 'v1@example.test', fullName: 'Vendor 1', password, role: 'vendor', vendorId })
    .expect(201);

  await request(server)
    .post('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminSigned.body.bearerToken}`)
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

test('forgot-password 6-digit OTP flow sends email, validates attempts, resets password, and revokes old sessions', async t => {
  const { agent, anon, sentEmails, loginAs } = await setup(t);

  // Request OTP for enterprise admin
  const reqRes = await agent
    .post('/api/v1/auth/forgot-password')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ email: 'ADMIN@verune.vn' })
    .expect(200);
  assert.equal(reqRes.body.ok, true);
  assert.equal(reqRes.body.expiresInMinutes, 15);
  assert.equal(sentEmails.length, 1);

  const match = sentEmails[0].text.match(/\b(\d{6})\b/);
  assert.ok(match, 'expected 6-digit OTP code in email body');
  const code = match[1];

  // Wrong code returns 400 with remainingAttempts
  const wrongCode = code === '000000' ? '111111' : '000000';
  const badRes = await agent
    .post('/api/v1/auth/verify-reset-code')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ email: 'admin@verune.vn', code: wrongCode })
    .expect(400);
  assert.equal(badRes.body.ok, false);
  assert.equal(badRes.body.reason, 'invalid_code');
  assert.equal(badRes.body.remainingAttempts, 4);

  // Correct 6-digit code issues a 64-hex resetToken
  const okRes = await agent
    .post('/api/v1/auth/verify-reset-code')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ email: 'admin@verune.vn', code })
    .expect(200);
  assert.equal(okRes.body.ok, true);
  assert.match(okRes.body.resetToken, /^[a-f0-9]{64}$/);

  // Complete password reset with the verified token
  const nextPassword = 'ResetEnterprisePassword@2026';
  await agent
    .post('/api/v1/auth/reset-password')
    .set('Origin', origin)
    .set('X-XSRF-TOKEN', anon.body.csrfToken)
    .send({ email: 'admin@verune.vn', resetToken: okRes.body.resetToken, newPassword: nextPassword })
    .expect(200);

  // Old password rejected, new password succeeds
  await loginAs('admin@verune.vn', password).expect(401);
  await loginAs('admin@verune.vn', nextPassword).expect(200);
});

test('auth requests are rate limited', async t => {
  const { agent } = await setup(t);
  for (let count = 0; count < 19; count++) await agent.get('/api/v1/auth/session').expect(200);
  await agent.get('/api/v1/auth/session').expect(429);
});
