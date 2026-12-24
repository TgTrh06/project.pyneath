import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Subject } from 'rxjs';
import type { Request, Response } from 'express';
import { IdentityService } from '../src/modules/identity/application/identity.service';
import type { IdentityCrypto, IdentityRepository } from '../src/modules/identity/application/identity.ports';
import type { AccountIdentity } from '../src/modules/identity/domain/identity';
import { IdentityHttpAdapter } from '../src/modules/identity/presentation/identity-http.adapter';
import { readApiConfig } from '../src/platform/config/api-config';
import { BusinessError } from '../src/shared/kernel/business-error';

const oldToken = 'a'.repeat(64);
const nextToken = 'b'.repeat(64);
const csrfToken = 'c'.repeat(64);
const now = new Date('2026-12-19T00:00:00Z');

const sampleAccount: AccountIdentity = {
  id: 'owner',
  email: 'fixture@example.test',
  fullName: 'Owner',
  role: 'admin',
  organizationId: 'org-1',
  organizationName: 'Org 1',
  vendorId: null,
};

function setup(rotateSession: IdentityRepository['rotateSession']) {
  let count = 0;
  const events = { revokedSessions: new Subject<string>(), deletedAccounts: new Subject<string>() };
  const repository: IdentityRepository = {
    findAccount: async () => undefined,
    findAccountById: async () => undefined,
    getOrganization: async () => undefined,
    updateOrganization: async () => undefined,
    listOrgUsers: async () => [],
    createOrgUser: async () => undefined,
    updateOrgUserStatus: async () => undefined,
    updateOrgUserRole: async () => undefined,
    updateUserPasswordHash: async () => false,
    revokeUserSessions: async () => undefined,
    vendorBelongsToOrg: async () => false,
    findSession: async () => undefined,
    rotateSession,
    revoke: async () => undefined,
    deleteAccount: async () => undefined,
  };
  const crypto: IdentityCrypto = {
    token: () => (count++ % 2 === 0 ? nextToken : csrfToken),
    hashToken: value => `hash:${value}`,
    equal: (a, b) => a === b,
    hashPassword: async () => 'fixture-hash',
    verifyPassword: async () => false,
  };
  const core = new IdentityService(repository, crypto, { now: () => now }, events);
  return { core, repository, crypto, events, http: new IdentityHttpAdapter(core, readApiConfig({})) };
}

test('rotation failure produces neither a revocation event nor a replacement cookie', async () => {
  const fixture = setup(async () => { throw new Error('fixture transaction rollback'); });
  const notifications: string[] = [];
  const cookies: unknown[] = [];
  fixture.events.revokedSessions.subscribe(value => notifications.push(value));
  const response = {
    cookie: (...value: unknown[]) => cookies.push(value),
    clearCookie: (...value: unknown[]) => cookies.push(value),
  } as unknown as Response;
  await assert.rejects(
    fixture.http.issue({ headers: { cookie: `VERUNE_SESSION=${oldToken}` } } as Request, response, sampleAccount),
  );
  assert.deepEqual(notifications, []);
  assert.deepEqual(cookies, []);
});

test('successful rotation persists expiry before publishing revocation and omits bearerToken unless requested', async () => {
  const order: string[] = [];
  const fixture = setup(async (oldHash, value) => {
    if (oldHash !== undefined) {
      assert.equal(oldHash, `hash:${oldToken}`);
    }
    assert.deepEqual(value, {
      tokenHash: `hash:${nextToken}`,
      csrfToken,
      userId: 'owner',
      expiresAt: new Date(now.getTime() + 7 * 86400000),
    });
    order.push('committed');
  });
  fixture.events.revokedSessions.subscribe(() => order.push('revoked'));
  const sessionOnly = await fixture.core.issue(oldToken, sampleAccount);
  assert.deepEqual(order, ['committed', 'revoked']);
  assert.deepEqual(sessionOnly.response, { authenticated: true, account: sampleAccount, csrfToken });

  const loginResult = await fixture.core.issue(undefined, sampleAccount, { includeBearerToken: true });
  assert.equal(loginResult.response.bearerToken, loginResult.token);
});

test('unknown-account and disabled-account logins run password check and fail uniformly', async () => {
  const fixture = setup(async () => undefined);
  let checks = 0;
  fixture.crypto.verifyPassword = async (_password, encoded) => {
    checks++;
    assert.equal(encoded, undefined);
    return false;
  };
  await assert.rejects(
    fixture.core.login('missing@example.test', 'private-password'),
    error => error instanceof BusinessError && error.code === 'UNAUTHENTICATED',
  );
  assert.equal(checks, 1);

  fixture.repository.findAccount = async () => ({
    ...sampleAccount,
    passwordHash: 'hash',
    status: 'disabled',
    createdAt: now,
  });
  fixture.crypto.verifyPassword = async () => true;
  await assert.rejects(
    fixture.core.login('fixture@example.test', 'private-password'),
    error => error instanceof BusinessError && error.code === 'UNAUTHENTICATED',
  );
});

test('failed revocation emits no event and duplicate valid logout tokens are processed once', async () => {
  const fixture = setup(async () => undefined);
  const events: string[] = [];
  fixture.events.revokedSessions.subscribe(value => events.push(value));
  fixture.repository.revoke = async () => { throw new Error('fixture unavailable'); };
  await assert.rejects(fixture.core.logout([oldToken]));
  assert.deepEqual(events, []);
  let writes = 0;
  fixture.repository.revoke = async () => { writes++; };
  await fixture.core.logout([oldToken, undefined, oldToken, 'invalid']);
  assert.equal(writes, 1);
  assert.deepEqual(events, [`hash:${oldToken}`]);
});
