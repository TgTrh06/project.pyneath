import type {
  AccountIdentity,
  AccountRecord,
  AccountRole,
  AccountStatus,
  AdminUserRecord,
  ApprovalPolicyConfig,
  IdentityAuditEvent,
  OrganizationEntity,
  PasswordResetCodeRecord,
  PasswordResetRequestedEvent,
  SessionIdentity,
  SessionRecord,
} from '../domain/identity';
import type { EventChannel, EventSource } from '../../../shared/kernel/events';
import type { TransactionContext } from '../../../shared/kernel/unit-of-work';

export interface CreateOrgUserInput {
  organizationId: string;
  email: string;
  fullName: string;
  passwordHash: string;
  role: AccountRole;
  vendorId: string | null;
}

export interface IdentityRepository {
  findAccount(email: string): Promise<AccountRecord | undefined>;
  findAccountById(userId: string): Promise<AccountRecord | undefined>;
  getOrganization(organizationId: string): Promise<OrganizationEntity | undefined>;
  updateOrganization(
    organizationId: string,
    input: { name: string; taxCode: string; approvalPolicy?: Partial<ApprovalPolicyConfig> },
  ): Promise<OrganizationEntity | undefined>;
  listOrgUsers(organizationId: string): Promise<AdminUserRecord[]>;
  createOrgUser(input: CreateOrgUserInput, context?: TransactionContext): Promise<AdminUserRecord | undefined>;
  updateOrgUserStatus(
    organizationId: string,
    userId: string,
    status: AccountStatus,
  ): Promise<AdminUserRecord | undefined>;
  updateOrgUserRole(
    organizationId: string,
    userId: string,
    role: 'admin' | 'accountant',
  ): Promise<AdminUserRecord | undefined>;
  updateUserPasswordHash(organizationId: string, userId: string, passwordHash: string): Promise<boolean>;
  revokeUserSessions(userId: string, exceptTokenHash?: string): Promise<void>;
  vendorBelongsToOrg(organizationId: string, vendorId: string): Promise<boolean>;
  findSession(tokenHash: string): Promise<SessionIdentity | undefined>;
  rotateSession(oldHash: string | undefined, value: SessionRecord): Promise<void>;
  revoke(tokenHash: string): Promise<void>;
  deleteAccount(accountId: string, context?: TransactionContext): Promise<void>;
  createPasswordResetCode(input: {
    organizationId: string;
    userId: string;
    codeHash: string;
    maxAttempts: number;
    expiresAt: Date;
    now: Date;
  }): Promise<PasswordResetCodeRecord>;
  findLatestPasswordResetCode(userId: string): Promise<PasswordResetCodeRecord | undefined>;
  incrementPasswordResetAttempts(id: string): Promise<PasswordResetCodeRecord | undefined>;
  markPasswordResetCodeVerified(
    id: string,
    resetTokenHash: string,
    verifiedAt: Date,
    resetTokenExpiresAt: Date,
  ): Promise<boolean>;
  consumePasswordResetCode(id: string, consumedAt: Date): Promise<boolean>;
}

export const IDENTITY_REPOSITORY = Symbol('IDENTITY_REPOSITORY');

export interface IdentityMailer {
  send(input: {
    to: string;
    subject: string;
    text: string;
    html?: string;
  }): Promise<{ status: 'sent' | 'failed' | 'skipped'; provider: string; error?: string }>;
}

export const IDENTITY_MAILER = Symbol('IDENTITY_MAILER');

export interface IdentityCrypto {
  token(): string;
  otpCode(): string;
  hashToken(token: string): string;
  equal(left: string, right: string): boolean;
  hashPassword(password: string): Promise<string>;
  verifyPassword(password: string, encoded?: string): Promise<boolean>;
}

export interface IdentityEvents {
  revokedSessions: EventChannel<string>;
  deletedAccounts: EventChannel<string>;
  passwordResetRequested?: EventChannel<PasswordResetRequestedEvent>;
  auditEvents?: EventChannel<IdentityAuditEvent>;
}

export interface IdentityAccess {
  readonly revokedSessions: EventSource<string>;
  readonly deletedAccounts: EventSource<string>;
  readonly passwordResetRequested: EventSource<PasswordResetRequestedEvent>;
  readonly auditEvents?: EventSource<IdentityAuditEvent>;
  session(token?: string): Promise<SessionIdentity | undefined>;
  csrf(token: string | undefined, submitted: string | undefined, originMatches: boolean): Promise<SessionIdentity>;
  hashToken(token: string): string;
  logout(tokens: Array<string | undefined>): Promise<void>;
  verifyAccountPassword(email: string, password: string): Promise<boolean>;
  notifyAccountDeleted(accountId: string): void;
}

export interface IssuedSession {
  token: string;
  maxAge: number;
  response: {
    authenticated: boolean;
    account: AccountIdentity | null;
    csrfToken: string;
    bearerToken?: string;
  };
}

export const IDENTITY_ACCESS = Symbol('IDENTITY_ACCESS');
