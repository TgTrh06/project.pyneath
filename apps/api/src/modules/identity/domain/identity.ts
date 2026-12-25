export type AccountRole = 'admin' | 'accountant' | 'vendor';
export type AccountStatus = 'active' | 'disabled';

export interface AccountIdentity {
  id: string;
  email: string;
  fullName: string;
  role: AccountRole;
  organizationId: string;
  organizationName: string;
  vendorId: string | null;
}

export interface ApprovalPolicyConfig {
  tolerancePct: number;
  toleranceVnd: number;
  accountantSelfApproveMaxVnd: number;
  enforceSeparationOfDuties: boolean;
}

export const DEFAULT_APPROVAL_POLICY: ApprovalPolicyConfig = {
  tolerancePct: 2,
  toleranceVnd: 50000,
  accountantSelfApproveMaxVnd: 0,
  enforceSeparationOfDuties: false,
};

export function normalizeApprovalPolicy(raw?: Partial<ApprovalPolicyConfig> | null): ApprovalPolicyConfig {
  return {
    tolerancePct:
      typeof raw?.tolerancePct === 'number' && Number.isFinite(raw.tolerancePct)
        ? Math.max(0, Math.min(20, raw.tolerancePct))
        : DEFAULT_APPROVAL_POLICY.tolerancePct,
    toleranceVnd:
      typeof raw?.toleranceVnd === 'number' && Number.isFinite(raw.toleranceVnd)
        ? Math.max(0, Math.min(10_000_000, Math.round(raw.toleranceVnd)))
        : DEFAULT_APPROVAL_POLICY.toleranceVnd,
    accountantSelfApproveMaxVnd:
      typeof raw?.accountantSelfApproveMaxVnd === 'number' && Number.isFinite(raw.accountantSelfApproveMaxVnd)
        ? Math.max(0, Math.round(raw.accountantSelfApproveMaxVnd))
        : DEFAULT_APPROVAL_POLICY.accountantSelfApproveMaxVnd,
    enforceSeparationOfDuties: Boolean(raw?.enforceSeparationOfDuties ?? false),
  };
}

export interface OrganizationEntity {
  id: string;
  name: string;
  taxCode: string;
  status: AccountStatus;
  approvalPolicy?: ApprovalPolicyConfig;
  createdAt: Date;
}

export interface IdentityAuditEvent {
  organizationId: string;
  actorId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  payload: Record<string, unknown>;
}

export interface AccountRecord extends AccountIdentity {
  passwordHash: string;
  status: AccountStatus;
  createdAt: Date;
}

export interface AdminUserRecord extends AccountIdentity {
  status: AccountStatus;
  createdAt: Date;
}

export interface SessionRecord {
  tokenHash: string;
  userId: string | null;
  csrfToken: string;
  expiresAt: Date;
}

export interface SessionIdentity {
  session: SessionRecord;
  account: AccountIdentity | null;
}

export interface PasswordResetCodeRecord {
  id: string;
  organizationId: string;
  userId: string;
  codeHash: string;
  resetTokenHash: string | null;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  verifiedAt: Date | null;
  resetTokenExpiresAt: Date | null;
  consumedAt: Date | null;
  createdAt: Date;
}

export interface PasswordResetRequestedEvent {
  organizationId: string;
  userId: string;
  email: string;
  fullName: string;
  role: AccountRole;
  expiresInMinutes: number;
}

export type VerifyPasswordResetCodeResult =
  | { valid: true; resetToken: string; expiresInMinutes: number }
  | { valid: false; reason: 'invalid_code' | 'too_many_attempts'; remainingAttempts?: number };

export const PASSWORD_RESET_CODE_TTL_MS = 15 * 60 * 1000;
export const PASSWORD_RESET_TOKEN_TTL_MS = 10 * 60 * 1000;
export const PASSWORD_RESET_COOLDOWN_MS = 60 * 1000;
export const PASSWORD_RESET_MAX_ATTEMPTS = 5;

export const validSessionToken = (token: string | undefined): token is string =>
  Boolean(token && /^[a-f0-9]{64}$/.test(token));

export const sessionLifetime = (authenticated: boolean) => (authenticated ? 7 * 86400000 : 3600000);
