import { BusinessError } from '../../../shared/kernel/business-error';
import type { Clock } from '../../../shared/kernel/clock';
import {
  validSessionToken,
  sessionLifetime,
  type AccountIdentity,
  type AccountRole,
  type AccountStatus,
  type AdminUserRecord,
  type OrganizationEntity,
} from '../domain/identity';
import type {
  IdentityAccess,
  IdentityCrypto,
  IdentityEvents,
  IdentityRepository,
  IssuedSession,
} from './identity.ports';

function toAccountIdentity(record: AccountIdentity): AccountIdentity {
  return {
    id: record.id,
    email: record.email,
    fullName: record.fullName,
    role: record.role,
    organizationId: record.organizationId,
    organizationName: record.organizationName,
    vendorId: record.vendorId,
  };
}

export class IdentityService implements IdentityAccess {
  private readonly attempts = new Map<string, { count: number; until: number }>();
  readonly revokedSessions;
  readonly deletedAccounts;

  constructor(
    private readonly repository: IdentityRepository,
    private readonly crypto: IdentityCrypto,
    private readonly clock: Clock,
    private readonly events: IdentityEvents,
  ) {
    this.revokedSessions = { subscribe: events.revokedSessions.subscribe.bind(events.revokedSessions) };
    this.deletedAccounts = { subscribe: events.deletedAccounts.subscribe.bind(events.deletedAccounts) };
  }

  hashToken(token: string) {
    return this.crypto.hashToken(token);
  }

  async session(token?: string) {
    return validSessionToken(token) ? this.repository.findSession(this.hashToken(token)) : undefined;
  }

  async verifyAccountPassword(email: string, password: string) {
    const account = await this.repository.findAccount(email.trim().toLowerCase());
    return Boolean(
      account && account.status === 'active' && (await this.crypto.verifyPassword(password, account.passwordHash)),
    );
  }

  async login(email: string, password: string): Promise<AccountIdentity> {
    const normalizedEmail = email.trim().toLowerCase();
    const account = await this.repository.findAccount(normalizedEmail);
    // Always run the password check, including the missing-account dummy hash path.
    const verified = await this.crypto.verifyPassword(password, account?.passwordHash);
    if (!verified || !account || account.status !== 'active') {
      throw new BusinessError('UNAUTHENTICATED');
    }
    return toAccountIdentity(account);
  }

  async getOrganization(actor: AccountIdentity): Promise<OrganizationEntity> {
    const org = await this.repository.getOrganization(actor.organizationId);
    if (!org) throw new BusinessError('NOT_FOUND');
    return org;
  }

  async updateOrganization(
    actor: AccountIdentity,
    input: { name: string; taxCode: string },
  ): Promise<OrganizationEntity> {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const updated = await this.repository.updateOrganization(actor.organizationId, {
      name: input.name.trim(),
      taxCode: input.taxCode.trim(),
    });
    if (!updated) throw new BusinessError('NOT_FOUND');
    return updated;
  }

  async changePassword(
    actor: AccountIdentity,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const account = await this.repository.findAccountById(actor.id);
    const verified = await this.crypto.verifyPassword(currentPassword, account?.passwordHash);
    if (!verified || !account || account.status !== 'active') {
      throw new BusinessError('UNAUTHENTICATED');
    }
    const nextHash = await this.crypto.hashPassword(newPassword);
    const ok = await this.repository.updateUserPasswordHash(actor.organizationId, actor.id, nextHash);
    if (!ok) throw new BusinessError('NOT_FOUND');
  }

  async listOrgUsers(actor: AccountIdentity): Promise<AdminUserRecord[]> {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    return this.repository.listOrgUsers(actor.organizationId);
  }

  async createOrgUser(
    actor: AccountIdentity,
    input: {
      email: string;
      fullName: string;
      password: string;
      role: AccountRole;
      vendorId?: string | null;
    },
  ): Promise<AdminUserRecord> {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const vendorId = input.role === 'vendor' ? (input.vendorId ?? null) : null;
    if (input.role === 'vendor') {
      if (!vendorId) throw new BusinessError('VALIDATION_FAILED');
      const belongs = await this.repository.vendorBelongsToOrg(actor.organizationId, vendorId);
      if (!belongs) throw new BusinessError('FORBIDDEN');
    }
    const passwordHash = await this.crypto.hashPassword(input.password);
    const created = await this.repository.createOrgUser({
      organizationId: actor.organizationId,
      email: input.email.trim().toLowerCase(),
      fullName: input.fullName.trim(),
      passwordHash,
      role: input.role,
      vendorId,
    });
    if (!created) throw new BusinessError('STATE_CONFLICT');
    return created;
  }

  async updateOrgUserStatus(
    actor: AccountIdentity,
    userId: string,
    status: AccountStatus,
  ): Promise<AdminUserRecord> {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    if (userId === actor.id && status === 'disabled') throw new BusinessError('STATE_CONFLICT');
    const updated = await this.repository.updateOrgUserStatus(actor.organizationId, userId, status);
    if (!updated) throw new BusinessError('NOT_FOUND');
    if (status === 'disabled') {
      await this.repository.revokeUserSessions(userId);
    }
    return updated;
  }

  async updateOrgUserRole(
    actor: AccountIdentity,
    userId: string,
    role: 'admin' | 'accountant',
  ): Promise<AdminUserRecord> {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    if (userId === actor.id && role !== 'admin') throw new BusinessError('STATE_CONFLICT');
    const users = await this.repository.listOrgUsers(actor.organizationId);
    const target = users.find(u => u.id === userId);
    if (!target) throw new BusinessError('NOT_FOUND');
    if (target.role === 'vendor') throw new BusinessError('STATE_CONFLICT');
    const updated = await this.repository.updateOrgUserRole(actor.organizationId, userId, role);
    if (!updated) throw new BusinessError('NOT_FOUND');
    return updated;
  }

  async resetOrgUserPassword(
    actor: AccountIdentity,
    userId: string,
    newPassword: string,
  ): Promise<void> {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const nextHash = await this.crypto.hashPassword(newPassword);
    const ok = await this.repository.updateUserPasswordHash(actor.organizationId, userId, nextHash);
    if (!ok) throw new BusinessError('NOT_FOUND');
    await this.repository.revokeUserSessions(userId);
  }

  async csrf(token: string | undefined, submitted: string | undefined, originMatches: boolean) {
    const current = await this.session(token);
    const expected = current?.session.csrfToken;
    if (
      !originMatches ||
      !validSessionToken(submitted) ||
      !expected ||
      submitted.length !== expected.length ||
      !this.crypto.equal(submitted, expected) ||
      !current
    ) {
      throw new BusinessError('FORBIDDEN');
    }
    return current;
  }

  async issue(
    oldToken: string | undefined,
    account: AccountIdentity | null,
    options?: { includeBearerToken?: boolean },
  ): Promise<IssuedSession> {
    const token = this.crypto.token();
    const csrfToken = this.crypto.token();
    const maxAge = sessionLifetime(Boolean(account));
    await this.repository.rotateSession(oldToken ? this.hashToken(oldToken) : undefined, {
      tokenHash: this.hashToken(token),
      userId: account?.id ?? null,
      csrfToken,
      expiresAt: new Date(this.clock.now().getTime() + maxAge),
    });
    if (oldToken) this.events.revokedSessions.next(this.hashToken(oldToken));
    return {
      token,
      maxAge,
      response: {
        authenticated: Boolean(account),
        account,
        csrfToken,
        ...(options?.includeBearerToken && account ? { bearerToken: token } : {}),
      },
    };
  }

  async logout(tokens: Array<string | undefined>) {
    for (const token of new Set(tokens)) {
      if (validSessionToken(token)) {
        const hash = this.hashToken(token);
        await this.repository.revoke(hash);
        this.events.revokedSessions.next(hash);
      }
    }
  }

  notifyAccountDeleted(accountId: string) {
    this.events.deletedAccounts.next(accountId);
  }

  limit(client: string) {
    const now = this.clock.now().getTime();
    for (const [key, value] of this.attempts) if (value.until < now) this.attempts.delete(key);
    const entry = this.attempts.get(client) ?? { count: 0, until: now + 60000 };
    if (++entry.count > 20 || (!this.attempts.has(client) && this.attempts.size >= 10000)) {
      throw new BusinessError('RATE_LIMITED');
    }
    this.attempts.set(client, entry);
  }
}
