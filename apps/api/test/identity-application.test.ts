import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Subject } from 'rxjs';
import type { Request, Response } from 'express';
import { IdentityService } from '../src/modules/identity/application/identity.service';
import type {
  IdentityCrypto,
  IdentityMailer,
  IdentityRepository,
} from '../src/modules/identity/application/identity.ports';
import type {
  AccountIdentity,
  PasswordResetCodeRecord,
  PasswordResetRequestedEvent,
} from '../src/modules/identity/domain/identity';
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
  let currentNow = new Date(now.getTime());
  const resetCodes: PasswordResetCodeRecord[] = [];
  const sentEmails: Array<{ to: string; subject: string; text: string; html?: string }> = [];
  const events = {
    revokedSessions: new Subject<string>(),
    deletedAccounts: new Subject<string>(),
    passwordResetRequested: new Subject<PasswordResetRequestedEvent>(),
  };
  const mailer: IdentityMailer = {
    send: async input => {
      sentEmails.push(input);
      return { status: 'sent', provider: 'smtp' };
    },
  };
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
    createPasswordResetCode: async input => {
      for (const existing of resetCodes) {
        if (existing.userId === input.userId && !existing.consumedAt) existing.consumedAt = input.now;
      }
      const created: PasswordResetCodeRecord = {
        id: `reset-${resetCodes.length + 1}`,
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
      resetCodes.push(created);
      return created;
    },
    findLatestPasswordResetCode: async userId =>
      [...resetCodes].reverse().find(row => row.userId === userId),
    incrementPasswordResetAttempts: async id => {
      const row = resetCodes.find(item => item.id === id && !item.consumedAt);
      if (!row) return undefined;
      row.attempts += 1;
      return row;
    },
    markPasswordResetCodeVerified: async (id, resetTokenHash, verifiedAt, resetTokenExpiresAt) => {
      const row = resetCodes.find(item => item.id === id && !item.consumedAt);
      if (!row) return false;
      row.resetTokenHash = resetTokenHash;
      row.verifiedAt = verifiedAt;
      row.resetTokenExpiresAt = resetTokenExpiresAt;
      return true;
    },
    consumePasswordResetCode: async (id, consumedAt) => {
      const row = resetCodes.find(item => item.id === id && !item.consumedAt);
      if (!row) return false;
      row.consumedAt = consumedAt;
      return true;
    },
  };
  const crypto: IdentityCrypto = {
    token: () => (count++ % 2 === 0 ? nextToken : csrfToken),
    otpCode: () => '482913',
    hashToken: value => `hash:${value}`,
    equal: (a, b) => a === b,
    hashPassword: async pw => `hashed:${pw}`,
    verifyPassword: async () => false,
  };
  const core = new IdentityService(repository, crypto, { now: () => currentNow }, events, mailer);
  const advanceMs = (ms: number) => {
    currentNow = new Date(currentNow.getTime() + ms);
  };
  return { core, repository, crypto, events, sentEmails, resetCodes, advanceMs, http: new IdentityHttpAdapter(core, readApiConfig({})) };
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

test('hybrid password reset enforces anti-enumeration, cooldown, 5-attempt lockout, and single-use resetToken', async () => {
  const fixture = setup(async () => undefined);
  const adminAlerts: PasswordResetRequestedEvent[] = [];
  fixture.events.passwordResetRequested.subscribe(evt => adminAlerts.push(evt));

  // Unknown email returns uniform ok response without sending mail or alerting admins
  const unknown = await fixture.core.requestPasswordReset('nobody@example.test');
  assert.deepEqual(unknown, { ok: true, cooldownSeconds: 60, expiresInMinutes: 15 });
  assert.equal(fixture.sentEmails.length, 0);
  assert.equal(adminAlerts.length, 0);

  let updatedHash = '';
  let revokedUserId = '';
  fixture.repository.findAccount = async email =>
    email === 'fixture@example.test'
      ? { ...sampleAccount, passwordHash: 'old-hash', status: 'active', createdAt: now }
      : undefined;
  fixture.repository.updateUserPasswordHash = async (_orgId, _userId, nextHash) => {
    updatedHash = nextHash;
    return true;
  };
  fixture.repository.revokeUserSessions = async userId => {
    revokedUserId = userId;
  };

  // Active account receives HTML+text 6-digit email AND emits Admin notification event
  const requested = await fixture.core.requestPasswordReset('  FIXTURE@example.test  ');
  assert.deepEqual(requested, { ok: true, cooldownSeconds: 60, expiresInMinutes: 15 });
  assert.equal(fixture.sentEmails.length, 1);
  assert.ok(fixture.sentEmails[0].text.includes('482913'));
  assert.ok(fixture.sentEmails[0].html?.includes('>4<'));
  assert.equal(adminAlerts.length, 1);
  assert.equal(adminAlerts[0].email, 'fixture@example.test');

  // Cooldown suppresses duplicate sends within 60s
  fixture.advanceMs(15_000);
  const duringCooldown = await fixture.core.requestPasswordReset('fixture@example.test');
  assert.equal(duringCooldown.ok, true);
  assert.equal(duringCooldown.cooldownSeconds, 45);
  assert.equal(fixture.sentEmails.length, 1);

  // Wrong codes count down remainingAttempts and lock at 5 attempts
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const wrong = await fixture.core.verifyPasswordResetCode('fixture@example.test', '000000');
    assert.deepEqual(wrong, { valid: false, reason: 'invalid_code', remainingAttempts: 5 - attempt });
  }
  const locked = await fixture.core.verifyPasswordResetCode('fixture@example.test', '000000');
  assert.deepEqual(locked, { valid: false, reason: 'too_many_attempts', remainingAttempts: 0 });

  // After cooldown, request a fresh code, verify it, and complete reset
  fixture.advanceMs(50_000);
  await fixture.core.requestPasswordReset('fixture@example.test');
  assert.equal(fixture.sentEmails.length, 2);

  const verified = await fixture.core.verifyPasswordResetCode('fixture@example.test', '482913');
  assert.equal(verified.valid, true);
  if (!verified.valid) throw new Error('expected valid OTP');
  assert.equal(verified.resetToken, nextToken);

  await fixture.core.resetPasswordWithToken('fixture@example.test', verified.resetToken, 'NewEnterprisePass@2026');
  assert.equal(updatedHash, 'hashed:NewEnterprisePass@2026');
  assert.equal(revokedUserId, 'owner');

  // Replaying consumed resetToken fails closed
  await assert.rejects(
    fixture.core.resetPasswordWithToken('fixture@example.test', verified.resetToken, 'AnotherPassword@2026'),
    error => error instanceof BusinessError && error.code === 'VALIDATION_FAILED',
  );
});
