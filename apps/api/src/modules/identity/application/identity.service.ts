import { BusinessError } from '../../../shared/kernel/business-error';
import type { Clock } from '../../../shared/kernel/clock';
import {
  PASSWORD_RESET_CODE_TTL_MS,
  PASSWORD_RESET_COOLDOWN_MS,
  PASSWORD_RESET_MAX_ATTEMPTS,
  PASSWORD_RESET_TOKEN_TTL_MS,
  validSessionToken,
  sessionLifetime,
  type AccountIdentity,
  type AccountRole,
  type AccountStatus,
  type AdminUserRecord,
  type ApprovalPolicyConfig,
  type IdentityAuditEvent,
  type OrganizationEntity,
  type PasswordResetRequestedEvent,
  type VerifyPasswordResetCodeResult,
} from '../domain/identity';
import type {
  IdentityAccess,
  IdentityCrypto,
  IdentityEvents,
  IdentityMailer,
  IdentityRepository,
  IssuedSession,
} from './identity.ports';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildResetCodeEmail(input: { fullName: string; code: string; expiresInMinutes: number }) {
  const digits = input.code.split('');
  const safeName = escapeHtml(input.fullName || 'anh/chị');
  const subject = `[Verune] Mã xác nhận đặt lại mật khẩu: ${input.code}`;
  const text = [
    `Xin chào ${input.fullName || 'anh/chị'},`,
    '',
    `Mã xác nhận 6 chữ số để đặt lại mật khẩu tài khoản Verune của bạn là: ${input.code}`,
    `Mã có hiệu lực trong ${input.expiresInMinutes} phút và tối đa 5 lần nhập sai.`,
    '',
    'Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email và liên hệ Quản trị viên doanh nghiệp.',
    '— Verune Enterprise Security',
  ].join('\n');

  const digitCells = digits
    .map(
      d =>
        `<td style="padding:0 4px;"><div style="width:42px;height:50px;line-height:50px;text-align:center;border-radius:10px;background:#102f28;color:#89ddb4;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:24px;font-weight:700;letter-spacing:1px;border:1px solid #254a40;">${d}</div></td>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="vi">
<body style="margin:0;padding:24px;background:#f8f7f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#222b27;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e5de;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="background:#102f28;padding:20px 28px;color:#f8f7f2;">
        <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#d3b77a;font-weight:600;">Verune Security</div>
        <div style="margin-top:4px;font-size:18px;font-weight:700;">Mã xác nhận đặt lại mật khẩu</div>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;">
        <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">Xin chào <strong>${safeName}</strong>,</p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#4a5851;">Nhập mã xác nhận 6 chữ số bên dưới vào màn hình Đăng nhập Verune để thiết lập mật khẩu mới:</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 20px;"><tr>${digitCells}</tr></table>
        <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#5d6b63;">Mã có hiệu lực trong <strong>${input.expiresInMinutes} phút</strong> (tối đa 5 lần nhập sai).</p>
        <p style="margin:0;font-size:12px;line-height:1.5;color:#7b8881;">Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này và báo cho Quản trị viên doanh nghiệp.</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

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
  readonly passwordResetRequested;
  readonly auditEvents;

  constructor(
    private readonly repository: IdentityRepository,
    private readonly crypto: IdentityCrypto,
    private readonly clock: Clock,
    private readonly events: IdentityEvents,
    private readonly mailer?: IdentityMailer,
  ) {
    this.revokedSessions = { subscribe: events.revokedSessions.subscribe.bind(events.revokedSessions) };
    this.deletedAccounts = { subscribe: events.deletedAccounts.subscribe.bind(events.deletedAccounts) };
    this.passwordResetRequested = {
      subscribe: (observer: (value: PasswordResetRequestedEvent) => void) =>
        events.passwordResetRequested
          ? events.passwordResetRequested.subscribe(observer)
          : { unsubscribe: () => undefined },
    };
    this.auditEvents = {
      subscribe: (observer: (value: IdentityAuditEvent) => void) =>
        events.auditEvents
          ? events.auditEvents.subscribe(observer)
          : { unsubscribe: () => undefined },
    };
  }

  private emitAudit(
    actor: AccountIdentity,
    action: string,
    targetType: string,
    targetId: string,
    payload: Record<string, unknown>,
  ) {
    this.events.auditEvents?.next({
      organizationId: actor.organizationId,
      actorId: actor.id,
      actorRole: actor.role,
      action,
      targetType,
      targetId,
      payload,
    });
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
    input: { name: string; taxCode: string; approvalPolicy?: Partial<ApprovalPolicyConfig> },
  ): Promise<OrganizationEntity> {
    if (actor.role !== 'admin') throw new BusinessError('FORBIDDEN');
    const updated = await this.repository.updateOrganization(actor.organizationId, {
      name: input.name.trim(),
      taxCode: input.taxCode.trim(),
      ...(input.approvalPolicy ? { approvalPolicy: input.approvalPolicy } : {}),
    });
    if (!updated) throw new BusinessError('NOT_FOUND');
    this.emitAudit(actor, 'organization.updated', 'organization', updated.id, {
      name: updated.name,
      taxCode: updated.taxCode,
      ...(input.approvalPolicy ? { approvalPolicy: updated.approvalPolicy } : {}),
    });
    return updated;
  }

  async changePassword(
    actor: AccountIdentity,
    currentPassword: string,
    newPassword: string,
    exceptTokenHash?: string,
  ): Promise<void> {
    const account = await this.repository.findAccountById(actor.id);
    const verified = await this.crypto.verifyPassword(currentPassword, account?.passwordHash);
    if (!verified || !account || account.status !== 'active') {
      throw new BusinessError('UNAUTHENTICATED');
    }
    const nextHash = await this.crypto.hashPassword(newPassword);
    const ok = await this.repository.updateUserPasswordHash(actor.organizationId, actor.id, nextHash);
    if (!ok) throw new BusinessError('NOT_FOUND');
    await this.repository.revokeUserSessions(actor.id, exceptTokenHash);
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
    this.emitAudit(actor, 'user.created', 'user', created.id, {
      email: created.email,
      role: created.role,
      vendorId: created.vendorId,
    });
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
    this.emitAudit(actor, 'user.status_updated', 'user', updated.id, {
      email: updated.email,
      status,
    });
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
    this.emitAudit(actor, 'user.role_updated', 'user', updated.id, {
      email: updated.email,
      fromRole: target.role,
      toRole: role,
    });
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
    this.emitAudit(actor, 'user.password_reset', 'user', userId, {});
  }

  async requestPasswordReset(email: string): Promise<{
    ok: true;
    cooldownSeconds: number;
    expiresInMinutes: number;
  }> {
    const normalizedEmail = email.trim().toLowerCase();
    const expiresInMinutes = Math.round(PASSWORD_RESET_CODE_TTL_MS / 60000);
    const defaultCooldownSeconds = Math.round(PASSWORD_RESET_COOLDOWN_MS / 1000);
    const account = await this.repository.findAccount(normalizedEmail);
    if (!account || account.status !== 'active') {
      return { ok: true, cooldownSeconds: defaultCooldownSeconds, expiresInMinutes };
    }

    const now = this.clock.now();
    const latest = await this.repository.findLatestPasswordResetCode(account.id);
    if (latest && !latest.consumedAt) {
      const elapsed = now.getTime() - latest.createdAt.getTime();
      if (elapsed >= 0 && elapsed < PASSWORD_RESET_COOLDOWN_MS) {
        return {
          ok: true,
          cooldownSeconds: Math.max(1, Math.ceil((PASSWORD_RESET_COOLDOWN_MS - elapsed) / 1000)),
          expiresInMinutes,
        };
      }
    }

    const code = this.crypto.otpCode();
    const codeHash = this.crypto.hashToken(`otp:${account.id}:${code}`);
    await this.repository.createPasswordResetCode({
      organizationId: account.organizationId,
      userId: account.id,
      codeHash,
      maxAttempts: PASSWORD_RESET_MAX_ATTEMPTS,
      expiresAt: new Date(now.getTime() + PASSWORD_RESET_CODE_TTL_MS),
      now,
    });

    if (this.mailer) {
      const mail = buildResetCodeEmail({ fullName: account.fullName, code, expiresInMinutes });
      void this.mailer.send({
        to: account.email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      }).catch(() => undefined);
    }

    this.events.passwordResetRequested?.next({
      organizationId: account.organizationId,
      userId: account.id,
      email: account.email,
      fullName: account.fullName,
      role: account.role,
      expiresInMinutes,
    });

    return { ok: true, cooldownSeconds: defaultCooldownSeconds, expiresInMinutes };
  }

  async verifyPasswordResetCode(email: string, code: string): Promise<VerifyPasswordResetCodeResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const account = await this.repository.findAccount(normalizedEmail);
    if (!account || account.status !== 'active') {
      return { valid: false, reason: 'invalid_code' };
    }

    const now = this.clock.now();
    const record = await this.repository.findLatestPasswordResetCode(account.id);
    if (!record || record.consumedAt || record.expiresAt.getTime() <= now.getTime()) {
      return { valid: false, reason: 'invalid_code' };
    }
    if (record.attempts >= record.maxAttempts) {
      return { valid: false, reason: 'too_many_attempts', remainingAttempts: 0 };
    }

    const expectedHash = this.crypto.hashToken(`otp:${account.id}:${code.trim()}`);
    if (!this.crypto.equal(expectedHash, record.codeHash)) {
      const bumped = await this.repository.incrementPasswordResetAttempts(record.id);
      const nextAttempts = bumped?.attempts ?? record.attempts + 1;
      const remaining = Math.max(0, record.maxAttempts - nextAttempts);
      if (remaining === 0) {
        await this.repository.consumePasswordResetCode(record.id, now);
        return { valid: false, reason: 'too_many_attempts', remainingAttempts: 0 };
      }
      return { valid: false, reason: 'invalid_code', remainingAttempts: remaining };
    }

    const resetToken = this.crypto.token();
    const resetTokenHash = this.crypto.hashToken(`reset:${account.id}:${resetToken}`);
    const resetTokenExpiresAt = new Date(now.getTime() + PASSWORD_RESET_TOKEN_TTL_MS);
    const verified = await this.repository.markPasswordResetCodeVerified(
      record.id,
      resetTokenHash,
      now,
      resetTokenExpiresAt,
    );
    if (!verified) {
      return { valid: false, reason: 'invalid_code' };
    }

    return {
      valid: true,
      resetToken,
      expiresInMinutes: Math.round(PASSWORD_RESET_TOKEN_TTL_MS / 60000),
    };
  }

  async resetPasswordWithToken(email: string, resetToken: string, newPassword: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const account = await this.repository.findAccount(normalizedEmail);
    if (!account || account.status !== 'active') {
      throw new BusinessError('VALIDATION_FAILED');
    }

    const now = this.clock.now();
    const record = await this.repository.findLatestPasswordResetCode(account.id);
    if (
      !record ||
      record.consumedAt ||
      !record.resetTokenHash ||
      !record.resetTokenExpiresAt ||
      record.resetTokenExpiresAt.getTime() <= now.getTime()
    ) {
      throw new BusinessError('VALIDATION_FAILED');
    }

    const submittedHash = this.crypto.hashToken(`reset:${account.id}:${resetToken}`);
    if (!this.crypto.equal(submittedHash, record.resetTokenHash)) {
      throw new BusinessError('VALIDATION_FAILED');
    }

    const consumed = await this.repository.consumePasswordResetCode(record.id, now);
    if (!consumed) throw new BusinessError('VALIDATION_FAILED');

    const nextHash = await this.crypto.hashPassword(newPassword);
    const updated = await this.repository.updateUserPasswordHash(account.organizationId, account.id, nextHash);
    if (!updated) throw new BusinessError('NOT_FOUND');
    await this.repository.revokeUserSessions(account.id);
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
    for (const [key, value] of this.attempts) {
      if (value.until < now) this.attempts.delete(key);
    }
    // Bounded LRU eviction so an IP spray can never globally lock out legitimate users.
    const existing = this.attempts.get(client);
    if (!existing && this.attempts.size >= 10000) {
      const oldestKey = this.attempts.keys().next().value;
      if (oldestKey !== undefined) this.attempts.delete(oldestKey);
    }
    const entry = existing ?? { count: 0, until: now + 60000 };
    if (++entry.count > 20) {
      throw new BusinessError('RATE_LIMITED');
    }
    // Refresh insertion order for LRU behavior
    if (existing) this.attempts.delete(client);
    this.attempts.set(client, entry);
  }
}
